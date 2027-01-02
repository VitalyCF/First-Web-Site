import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classicFiles } from './classic.js';
import { portfolioResponse } from './worker.js';
import { host, route, classicHost, previewHost } from './routes.js';

const assetRequests = [];
const env = {
  ASSETS: {
    fetch: async (r) => {
      assetRequests.push(r);
      return new Response(new URL(r.url).pathname);
    },
  },
};
const request = (path, hostname = host, method = 'GET') => {
  const url = new URL(path, 'https://' + hostname);
  return portfolioResponse(url, new Request(url, { method, headers: { cookie: 'test=1' } }), env, {});
};

test('leave the personal journal host and main editorial routes alone', async () => {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
  const goals = 'goals.kirshchenya.com';
  for (const domain of [host, classicHost, previewHost, goals]) {
    assert.ok(config.routes.some((r) => r.custom_domain && r.pattern === domain));
  }
  for (const path of [
    '/',
    '/admin',
    '/outside-work',
    '/media/x',
    '/api/kurs/',
    '/api/lab',
    '/api/books',
    '/books',
  ]) {
    assert.equal(request(path, goals), undefined);
  }
  for (const path of ['/admin', '/_emdash/admin', '/api/kurs/', '/api/portfolio-source/index']) {
    assert.equal(request(path), undefined);
  }
  for (const [path, key] of classicFiles) {
    assert.ok(config.assets.run_worker_first.includes(path));
    assert.equal(await (await request(path, classicHost)).text(), '/sides-media/' + key + '.page');
    assert.equal(await (await request(path, host)).text(), path);
  }
  assert.ok(config.assets.run_worker_first.includes('/sides-media/*'));
  assert.equal((await request('/sides-media/portfolio.page', goals)).status, 404);
});

test('the primary now serves the indexed portfolio and the original deep links', async () => {
  for (const path of [
    '/',
    '/life',
    '/work',
    '/index.html',
    '/cv',
    '/work-notes#practice',
    '/outside-work/music',
    '/projects',
    '/side-projects/wordcards',
    '/books',
    '/books/dune',
    '/awards',
    '/search',
    '/about',
    '/journal',
    '/journal/amsterdam-without-vices',
    '/horizon',
    '/fly',
    '/vinyl/',
  ]) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.ok(response.headers.get('content-type').includes('text/html'));
    assert.equal(response.headers.get('x-robots-tag'), null);
    assert.equal(response.headers.get('x-portfolio'), 'sides');
    assert.equal(
      await response.text(),
      path === '/vinyl/'
        ? '/sides-media/room.page'
        : path === '/horizon'
          ? '/sides-media/horizon.page'
          : '/sides-media/portfolio.page',
    );
    assert.equal(assetRequests.at(-1).headers.has('cookie'), false);
  }
  assert.equal((await request('/vinyl?q=1')).headers.get('location'), 'https://' + host + '/vinyl/?q=1');
  assert.equal(await (await request('/sides-media/sides.css')).text(), '/sides-media/sides.css');
  assert.equal((await request('/life', host, 'HEAD')).body, null);
  assert.equal(route(new URL('https://' + host + '/#story')).page, 'cv');
  assert.deepEqual(route(new URL('https://' + host + '/#outside')), { page: 'life', side: 'B' });
  assert.equal(route(new URL('https://' + host + '/projects#portfolio')).item, 'portfolio');
  assert.equal(route(new URL('https://' + host + '/side-projects/wordcards')).page, 'projects');
  assert.equal(route(new URL('https://' + host + '/books/dune')).item, 'dune');
  assert.equal(route(new URL('https://' + host + '/books/bad%20id')), null);
});

test('preserve the preview and former project links without forwarding private requests', async () => {
  for (const path of ['/life', '/outside-work/music', '/books?q=1', '/vinyl/']) {
    const response = await request(path, previewHost);
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), 'https://' + host + path);
  }
  for (const path of ['/projects/physics', '/side-projects/physics', '/projects#physics']) {
    assert.equal(route(new URL('https://' + host + path)).page, 'horizon');
  }
  assert.equal((await request('/projects/physics')).headers.get('location'), 'https://' + host + '/horizon');
  assert.match((await request('/horizon/agents.md')).headers.get('content-type'), /text\/markdown/);
  for (const path of ['/api/lab', '/admin', '/_emdash/admin', '/api/books', '/api/portfolio-source/index']) {
    for (const domain of [previewHost, classicHost]) {
      assert.equal((await request(path, domain)).status, 404);
      assert.equal((await request(path, domain, 'POST')).status, 405);
    }
  }
});

test('the classic host serves only read-only snapshots and their assets', async () => {
  for (const path of ['/', '/projects', '/work-notes', '/outside-work', '/vinyl/']) {
    const response = await request(path, classicHost);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-portfolio-archive'), 'classic');
    assert.match(response.headers.get('x-robots-tag'), /noindex/);
    const name = path === '/' ? 'index' : path.slice(1).replace(/\/$/, '');
    assert.equal(await response.text(), '/sides-media/classic-' + name + '.page');
    assert.equal(assetRequests.at(-1).headers.has('cookie'), false);
  }
  assert.equal(
    (await request('/outside-work/anna', classicHost)).headers.get('location'),
    'https://' + classicHost + '/outside-work#anna',
  );
  for (const path of ['/horizon', '/books', '/api/kurs/', '/sides-media/portfolio.page']) {
    assert.equal((await request(path, classicHost)).status, 404);
  }
  for (const path of ['portfolio', 'room', 'classic-index', 'agents']) {
    assert.equal((await request('/sides-media/' + path + '.page')).status, 404);
  }
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal((await request('/life', host, method)).status, 405);
  }
});

test('desktop and Apple icon probes resolve only on the portfolio and leave the classic mark intact', async () => {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
  assert.ok(config.assets.run_worker_first.includes('/favicon.svg'));
  for (const [path, name] of [
    ['/favicon.ico', 'vk.ico'],
    ['/favicon.svg', 'vk.svg'],
    ['/apple-touch-icon.png', 'vk-180.png'],
    ['/apple-touch-icon-precomposed.png', 'vk-180.png'],
    ['/site.webmanifest', 'site.webmanifest'],
  ]) {
    const target = '/sides-media/art/icons/' + name;
    assert.equal(await (await request(path)).text(), target);
    await request(path, host, 'HEAD');
    assert.equal(assetRequests.at(-1).method, 'HEAD');
    assert.equal((await request(path, host, 'POST')).status, 405);
    assert.equal(await (await request(target)).text(), target);
    assert.equal((await request(target, classicHost)).status, 404);
    assert.equal((await request(target, 'goals.kirshchenya.com')).status, 404);
  }
  assert.equal(await (await request('/favicon.svg', classicHost)).text(), '/favicon.svg');
  assert.equal(request('/apple-touch-icon.png', 'goals.kirshchenya.com'), undefined);
});
