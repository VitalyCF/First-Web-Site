import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { host } from './routes.js';
import media from '../media.json' with { type: 'json' };

// TLS provisioning and DNS can lag the first deployment of a custom domain.
const origin = 'https://' + host;
async function request(path, { status = 200, method = 'GET', attempts = 3 } = {}) {
  for (let n = 1; n <= attempts; n++) {
    try {
      const response = await fetch(origin + path, { method, signal: AbortSignal.timeout(12000) });
      assert.equal(new URL(response.url).origin, origin, path);
      assert.equal(response.status, status, path);
      return response;
    } catch (error) {
      if (n === attempts) throw new Error('Public preview check failed for ' + path, { cause: error });
      const pause = Math.min(n * 2000, 12000);
      console.warn('Retrying', origin + path, 'in', pause / 1000, 'seconds.', error.cause?.code || error.message);
      await delay(pause);
    }
  }
}

// The deploy runner can still have a negative DNS answer from the initial
// hostname check. Give the first HTTPS request a longer window than assets.
const home = await request('/', { attempts: 26 });
assert.equal(home.headers.get('x-portfolio-preview'), 'sides');
assert.match(home.headers.get('x-robots-tag') ?? '', /noindex/);
const html = await home.text();
assert.ok(html.includes('id="vk-sides"'));
const library = JSON.parse(html.match(/<script type="application\/json" id="library">([\s\S]*?)<\/script>/)[1]);
assert.ok(library.records.length >= 121);
assert.ok(
  library.data.cv.length && library.data.work.length && library.data.projects.length && library.data.life.length,
);
assert.equal(library.data.projects.filter(({ id }) => id === 'physics').length, 1);
const script = html.match(/<script type="module" src="(\/sides-media\/listen-[A-Z0-9]+\.js)"/)[1];
for (const path of [
  '/life',
  '/cv',
  '/outside-work',
  '/work-notes',
  '/projects',
  '/projects/physics',
  '/side-projects',
  '/books',
  '/awards',
  '/fly',
  '/search',
]) {
  const page = await request(path, { method: 'HEAD' });
  assert.equal(page.headers.get('x-portfolio-preview'), 'sides', path);
}
const shelf = await request('/api/books');
assert.ok(shelf.headers.get('etag'));
const { books, owner } = await shelf.json();
assert.ok(Array.isArray(books));
assert.equal(owner, false);
const room = await request('/vinyl');
assert.equal(new URL(room.url).pathname, '/vinyl/');
assert.equal(room.headers.get('x-portfolio-preview'), 'sides');
assert.ok((await room.text()).includes('href="/life"'));
for (const path of [
  script,
  '/sides-media/sides.css',
  '/sides-media/art/work.webp',
  '/sides-media/art/life.webp',
  '/sides-media/art/fly-days.webp',
  '/sides-media/vinyl.css',
  '/vinyl/collection.js',
]) {
  const asset = await request(path);
  assert.ok((await asset.arrayBuffer()).byteLength > 1000, path);
}
for (const { src, thumb } of Object.values(library.photos)) {
  for (const path of [src, thumb].filter(Boolean)) {
    const photo = await request(path);
    assert.equal(photo.headers.get('content-type'), 'image/webp', path);
    assert.equal((await photo.arrayBuffer()).byteLength, media[path.slice(7)].bytes, path);
  }
}
for (const path of ['/admin', '/api/kurs/', '/sides-media/portfolio.page']) {
  await request(path, { status: 404, method: 'HEAD' });
}
console.log('Verified ' + origin + ' and its published assets, reader routes and vinyl room.');
