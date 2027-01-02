import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { previewResponse } from './worker.js';
import { host, route } from './routes.js';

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
  return previewResponse(url, new Request(url, { method, headers: { cookie: 'test=1' } }), env, {});
};

test('only the added hostname serves the redesigned portfolio', async () => {
  const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
  assert.ok(config.routes.some((r) => r.custom_domain && r.pattern === host));
  for (const original of ['kirshchenya.com', 'goals.kirshchenya.com']) {
    assert.ok(config.routes.some((r) => r.custom_domain && r.pattern === original));
    for (const path of [
      '/',
      '/admin',
      '/outside-work',
      '/projects',
      '/work-notes',
      '/media/x',
      '/api/kurs/',
      '/api/books',
      '/books',
      '/vinyl/guest.js',
    ]) {
      assert.equal(request(path, original), undefined);
    }
    for (const path of ['/vinyl', '/vinyl/', '/vinyl/index.html']) {
      assert.ok(config.assets.run_worker_first.includes(path));
      assert.equal(await (await request(path, original)).text(), path);
    }
    assert.equal((await request('/sides-media/portfolio.page', original)).status, 404);
  }
  assert.ok(config.assets.run_worker_first.includes('/sides-media/*'));
});

test('preview HTML, assets and canonical links stay on their host', async () => {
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
    '/fly',
    '/vinyl/',
  ]) {
    const response = await request(path);
    assert.equal(response.status, 200, path);
    assert.ok(response.headers.get('content-type').includes('text/html'));
    assert.match(response.headers.get('x-robots-tag'), /noindex/);
    assert.equal(
      await response.text(),
      path === '/vinyl/' ? '/sides-media/room.page' : '/sides-media/portfolio.page',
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

test('preview disallows non-books writes and cannot dispatch admin, setup or private routes', async () => {
  for (const path of [
    '/admin',
    '/_emdash/admin',
    '/api/kurs/',
    '/sides-media/room.page',
    '/sides-media/portfolio.page',
    '/unrelated',
    '/cv/x/y',
  ]) {
    assert.equal((await request(path)).status, 404, path);
  }
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal((await request('/life', host, method)).status, 405);
  }
});
