import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { classicFiles } from './classic.js';
import { classicHost, host } from './routes.js';

const names = ['index', 'work-notes', 'outside-work', 'projects'];
const path = (name) => (name === 'index' ? '/' : '/' + name);
const collect = async (read) =>
  Object.fromEntries(await Promise.all(names.map(async (name) => [name, await read(name)])));

async function get(domain, pathname) {
  const url = 'https://' + domain + pathname;
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`Failed to load ${url} (HTTP ${response.status})`);
      return { html: await response.text(), headers: response.headers };
    } catch (error) {
      if (attempt >= 2) throw error;
      await delay(500 * (attempt + 1));
    }
  }
}

// On the first deployment only, take the snapshot from the previous primary.
// Later deployments import the frozen HTML independently of the current CMS.
// A failed or partial import must stop deployment before changing any route.
export async function sourcePages(live) {
  if (!live) {
    const published = await collect((name) =>
      readFile(new URL('../src/content/' + name + '.html', import.meta.url), 'utf8'),
    );
    return { published, archive: published };
  }
  const home = await get(host, '/');
  const moved = home.headers.get('x-portfolio') === 'sides';
  const archive = await collect(async (name) => {
    const result = moved
      ? await get(classicHost, path(name))
      : name === 'index'
        ? home
        : await get(host, path(name));
    const marker = name === 'index' ? 'class="about-copy"' : 'id="slides"';
    if (
      !result.html.includes(marker) ||
      result.html.includes('id="vk-sides"') ||
      (moved && result.headers.get('x-portfolio-archive') !== 'classic')
    ) {
      throw new Error('Invalid classic portfolio snapshot for ' + name);
    }
    return result.html;
  });
  const published = moved
    ? await collect(async (name) => {
        const response = await get(host, '/api/portfolio-source/' + name);
        return JSON.parse(response.html).html;
      })
    : archive;
  return { published, archive, moved };
}

// Pin the old vinyl player, track list, carousel and styles. Shared media
// remains at its original URLs. Never fetch or store a user's session.
export async function classicAssets(moved) {
  const assets = new Map([...classicFiles, ['/vinyl/', 'classic-vinyl']]);
  return Promise.all(
    Array.from(assets, async ([pathname, name]) => {
      const file = pathname === '/vinyl/' ? '/vinyl/index.html' : pathname;
      if (!moved) return [name, await readFile(new URL('../public' + file, import.meta.url))];
      const { html, headers } = await get(classicHost, pathname);
      if (!html || headers.get('x-portfolio-archive') !== 'classic') {
        throw new Error('Missing archived asset ' + pathname);
      }
      return [name, html];
    }),
  );
}
