import { readFile } from 'node:fs/promises';
import { DomUtils as dom, parseDocument } from 'htmlparser2';
import sanitize from 'sanitize-html';
import media from '../media.json' with { type: 'json' };
import thumbnails from '../src/content/thumbnails.json' with { type: 'json' };
import { physicsProject } from './physics.js';

const origin = 'https://kirshchenya.com';
const sections = { work: 'work-notes', life: 'outside-work', projects: 'projects' };
const elements = (node, tag) => dom.getElementsByTagName(tag, node.children);
const first = (node, tag) => elements(node, tag)[0];
const byClass = (node, name) => dom.getElementsByClassName(name, node.children)[0];
const text = (node) => (node ? dom.textContent(node).trim() : '');
const slug = (title) =>
  title
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// The static fallback pages and the published Astro/EmDash pages share the
// same article markup. Read only the four public pages, never CMS credentials.
async function page(name, live) {
  if (!live) {
    return parseDocument(await readFile(new URL(`../src/content/${name}.html`, import.meta.url), 'utf8'));
  }
  const path = name === 'index' ? '/' : '/' + name;
  const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Failed to load ${path} (HTTP ${response.status})`);
  return parseDocument(await response.text());
}

function prose(markup, path = '/') {
  return sanitize(markup, {
    allowedTags: [
      'p',
      'em',
      'i',
      'strong',
      'b',
      'cite',
      'a',
      'br',
      'span',
      'h3',
      'h4',
      'ul',
      'ol',
      'li',
      'blockquote',
      'code',
      'pre',
    ],
    allowedAttributes: { a: ['href', 'target', 'rel'], span: ['lang'] },
    allowedSchemes: ['https', 'http'],
    allowProtocolRelative: false,
    transformTags: {
      a(tagName, { href }) {
        const url = href && URL.parse(href, origin + path);
        if (!url || !['https:', 'http:'].includes(url.protocol)) return { tagName: 'span', attribs: {} };
        if (url.origin === origin && !url.pathname.startsWith('//')) {
          return { tagName, attribs: { href: url.pathname + url.search + url.hash } };
        }
        return { tagName, attribs: { href: url.href, target: '_blank', rel: 'noopener noreferrer' } };
      },
    },
  }).trim();
}

function photograph(figure, title) {
  const img = first(figure, 'img')?.attribs;
  const url = img?.src && URL.parse(img.src, origin);
  const width = Number(img?.width),
    height = Number(img?.height);
  if (
    !url ||
    url.origin !== origin ||
    !url.pathname.startsWith('/media/') ||
    !Object.hasOwn(media, url.pathname.slice('/media/'.length)) ||
    ![width, height].every((n) => Number.isSafeInteger(n) && n > 0)
  ) {
    throw new Error('Review photo source and dimensions for ' + title);
  }
  const src = url.pathname;
  const caption = text(first(figure, 'figcaption'));
  return { src, alt: img.alt?.trim() || caption || title, width, height, caption, thumb: thumbnails[src] };
}

function stories(document, name, photos) {
  const slides = dom.getElementById('slides', document.children);
  if (!slides) throw new Error('No published slides on /' + name);
  return elements(slides, 'article').map((article) => {
    const id = article.attribs.id;
    const heading = first(article, 'h2');
    if (!heading) throw new Error('Missing heading on /' + name + '#' + id);
    const title = text(heading);
    const figure = byClass(article, 'journal-photo');
    if (figure) photos[id] = photograph(figure, title);
    // Keep siblings such as the standalone project links and the Copenhagen list.
    const siblings = heading.parent.children;
    const body = siblings
      .slice(siblings.indexOf(heading) + 1)
      .map((node) => dom.getOuterHTML(node))
      .join('');
    const entry = { id, title, html: prose(body, '/' + name) };
    const topic = text(byClass(article, 'topic'));
    if (topic) entry.topic = topic;
    return entry;
  });
}

function experience(role) {
  const summary = first(role, 'summary');
  const title = text(first(summary, 'strong'));
  const company = dom.getInnerHTML(first(summary, 'small'));
  const date = dom.getInnerHTML(byClass(summary, 'date'));
  const body = dom.getInnerHTML(byClass(role, 'detail'));
  return { id: slug(title), title, html: prose(`<p><strong>${company}</strong><br>${date}</p>${body}`) };
}

// The AE paragraph is the only published source for the three awards.
function awards(roles) {
  const paragraph = roles
    .flatMap((role) => elements(role, 'p'))
    .map(text)
    .find((p) => /President[’']s Club/.test(p));
  const match = paragraph?.match(
    /(President[’']s Club) ([^(]+\([^)]+\)) and won the (Million Dollar Award) and the (Top MM AE Award) \(([^)]+)\)/,
  );
  if (!match) throw new Error('Review the award details in Experience');
  const [, club, streak, million, top, quarter] = match;
  return [
    [club, streak[0].toUpperCase() + streak.slice(1)],
    [million, ''],
    [top, quarter],
  ].map(([title, detail]) => ({
    id: slug(title),
    title,
    html: prose(`<p>Cloudflare${detail ? ' · ' + detail : ''}</p>`),
  }));
}

export async function loadContent({ live = process.env.SIDES_LIVE === '1' } = {}) {
  const [home, ...pages] = await Promise.all(['index', ...Object.values(sections)].map((name) => page(name, live)));
  const about = byClass(home, 'about-copy');
  const story = dom.getElementById('story', home.children);
  if (!about || !story) throw new Error('Missing introduction or experience on home page');
  const intro = prose(dom.getInnerHTML(about));
  const roles = elements(story, 'details');
  const photos = Object.create(null);
  const data = {};
  Object.entries(sections).forEach(([key, name], i) => {
    data[key] = stories(pages[i], name, photos);
  });
  // Preview only. A published project with this slug replaces the placeholder
  // in its editorial position without changing any shared links.
  if (!data.projects.some(({ id }) => id === physicsProject.id)) data.projects.push(physicsProject);
  data.cv = roles.map(experience);
  data.awards = awards(roles);

  // The reader has one shared ID namespace across both sides and all sections.
  const ids = new Set([...Object.keys(data), 'home', 'books', 'fly-cut', 'index', 'about', 'vinyl']);
  for (const [section, entries] of Object.entries(data)) {
    for (const { id, title, html } of entries) {
      if (
        !id ||
        !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(id) ||
        ids.has(id) ||
        Object.hasOwn(Object.prototype, id) ||
        !title ||
        !html
      ) {
        throw new Error(`Invalid or duplicate entry in ${section}: ${id}`);
      }
      ids.add(id);
    }
  }
  return { data, photos, intro };
}
