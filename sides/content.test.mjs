import { host, classicHost } from './routes.js';
import { sourcePages } from './source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from './content.mjs';
import media from '../media.json' with { type: 'json' };

test('both sides contain the full portfolio, photos and links', async () => {
  const { data, intro, photos } = await loadContent({ live: false });
  assert.deepEqual(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])), {
    work: 3,
    projects: 4,
    life: 12,
    journal: 1,
    cv: 5,
    awards: 3,
  });
  assert.equal(intro.match(/<p>/g).length, 3);
  assert.match(intro, /href="\/outside-work"/);
  assert.match(data.projects.find((e) => e.id === 'listening').html, /href="\/work-notes#practice"/);
  assert.match(data.projects.find((e) => e.id === 'wordcards').html, /https:\/\/app\.kirshchenya\.com\//);
  assert.deepEqual(
    data.journal.map((story) => story.id),
    ['amsterdam-without-vices'],
  );
  assert.match(data.journal[0].html, /<h3>Daydreaming[\s\S]*<ul>[\s\S]*happy here!/);
  for (const { id } of [...data.life, ...data.journal]) {
    const { src, alt, width, height, caption, thumb } = photos[id];
    assert.ok(alt && width && height && caption, id);
    assert.ok(media[src.slice(7)] && media[thumb.slice(7)], id);
    assert.notEqual(src, thumb);
  }
  assert.match(photos.fly.alt, /golden retriever/);
});

test('CV summaries keep the original role, employer and dates separate from the full description', async () => {
  const {
    data: { cv },
  } = await loadContent({ live: false });
  assert.equal(cv[0].date, 'Current role');
  assert.equal(cv[1].title, 'Senior Territory Account Executive');
  assert.equal(cv[1].company, 'Cloudflare · Amsterdam');
  assert.equal(cv[1].date, 'Sep 2022 – Jan 2026');
  assert.match(cv[1].html, /Million Dollar Award/);
  assert.match(cv.at(-1).company, /Information systems & business informatics/);
  for (const role of cv) {
    assert.ok(role.company && role.date && role.html.includes('<p>'));
    assert.ok(!role.html.includes(role.date));
  }
});

test('public sync reads the four published pages and sanitizes editorial HTML', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const { origin, pathname } = new URL(url);
    assert.equal(origin, 'https://kirshchenya.com');
    assert.equal(opts.redirect, 'error');
    const page = pathname === '/' ? 'index' : pathname.slice(1);
    const html = await readFile(new URL(`../src/content/${page}.html`, import.meta.url), 'utf8');
    return new Response(
      html.replace(
        'This is my personal site.',
        '<a href="javascript:alert(1)" onclick="alert(1)">New intro</a><script>alert(1)</script>',
      ),
    );
  });
  const { intro } = await loadContent({ live: true });
  assert.equal(mock.mock.callCount(), 4);
  assert.match(intro, /New intro/);
  assert.doesNotMatch(intro, /javascript:|onclick|<script|alert\(/);
});

test('later builds keep the archive unchanged and import new Journal entries from the public CMS view', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async (url) => {
    const { pathname, hostname } = new URL(url);
    if (hostname === host && pathname === '/') {
      return new Response('<div id="vk-sides"></div>', { headers: { 'X-Portfolio': 'sides' } });
    }
    const archived = hostname === classicHost;
    if (!archived) assert.ok(hostname === host && pathname.startsWith('/api/portfolio-source/'));
    const page = pathname.split('/').pop() || 'index';
    const html = await readFile(new URL('../src/content/' + page + '.html', import.meta.url), 'utf8');
    if (archived) return new Response(html, { headers: { 'X-Portfolio-Archive': 'classic' } });
    const newPost = '<article id="new-post"><h2>New post</h2><p>First entry.</p></article>';
    return Response.json({
      html: page === 'outside-work' ? html.replace(/<article /, newPost + '<article ') : html,
    });
  });
  const { published, archive } = await sourcePages(true);
  assert.equal(mock.mock.callCount(), 9);
  assert.doesNotMatch(archive['outside-work'], /New post/);
  const { data } = await loadContent({ source: published });
  assert.equal(data.life.length, 12);
  assert.deepEqual(
    data.journal.map((s) => s.id),
    ['new-post', 'amsterdam-without-vices'],
  );
});

test('refuse to overwrite the archive with the new shell or a partial response', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<div id="vk-sides"></div>'));
  await assert.rejects(sourcePages(true), /Invalid classic portfolio/);
});

test('an explicit live sync fails visibly on error instead of silently publishing stale content', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  await assert.rejects(loadContent({ live: true }), /HTTP 503/);
});
