import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { iconHead } from './icons.js';
import { host, previewHost, classicHost } from './routes.js';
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
      if (n === attempts) throw new Error('Public site check failed for ' + path, { cause: error });
      const pause = Math.min(n * 2000, 12000);
      console.warn(
        'Retrying',
        origin + path,
        'in',
        pause / 1000,
        'seconds.',
        error.cause?.code || error.message,
      );
      await delay(pause);
    }
  }
}

// The deploy runner can still have a negative DNS answer from the initial
// hostname check. Give the first HTTPS request a longer window than assets.
const home = await request('/', { attempts: 26 });
assert.equal(home.headers.get('x-portfolio'), 'sides');
assert.doesNotMatch(home.headers.get('x-robots-tag') ?? '', /noindex/);
const html = await home.text();
assert.ok(html.includes('id="vk-sides"'));
const library = JSON.parse(
  html.match(/<script type="application\/json" id="library">([\s\S]*?)<\/script>/)[1],
);
assert.ok(library.records.length >= 121);
assert.ok(
  library.data.cv.length &&
    library.data.work.length &&
    library.data.projects.length &&
    library.data.life.length,
);
assert.ok(library.data.journal.some(({ id }) => id === 'amsterdam-without-vices'));
assert.ok(!library.data.life.some(({ id }) => id === 'amsterdam-without-vices'));
assert.ok(!library.data.projects.some(({ id }) => id === 'physics'));
const script = html.match(/<script type="module" src="(\/sides-media\/listen-[A-Z0-9]+\.js)"/)[1];
for (const path of [
  '/life',
  '/about',
  '/journal',
  '/journal/amsterdam-without-vices',
  '/horizon',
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
  assert.equal(page.headers.get('x-portfolio'), 'sides', path);
}
const shelf = await request('/api/books');
assert.ok(shelf.headers.get('etag'));
const { books, owner } = await shelf.json();
assert.ok(Array.isArray(books));
assert.equal(owner, false);
const room = await request('/vinyl');
assert.equal(new URL(room.url).pathname, '/vinyl/');
assert.equal(room.headers.get('x-portfolio'), 'sides');
const roomHtml = await room.text();
assert.ok(roomHtml.includes('href="/life"'));
for (const page of [html, roomHtml, await (await request('/horizon')).text()]) {
  assert.ok(page.includes(iconHead), 'Check the installed icon links');
}
const manifest = await (await request('/site.webmanifest')).json();
assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable'));
for (const { src, sizes } of [
  ...manifest.icons,
  { src: '/apple-touch-icon.png', sizes: '180x180' },
  { src: '/sides-media/art/icons/vk-32.png', sizes: '32x32' },
]) {
  const response = await request(src);
  assert.match(response.headers.get('content-type'), /^image\/png/);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.readUInt32BE(0), 0x89504e47);
  assert.equal(bytes.readUInt32BE(16) + 'x' + bytes.readUInt32BE(20), sizes);
}
assert.equal(Buffer.from(await (await request('/favicon.ico')).arrayBuffer()).readUInt16LE(2), 1);
for (const path of [
  script,
  '/sides-media/sides.css',
  '/sides-media/art/work.webp',
  '/sides-media/art/dolomites.webp',
  '/sides-media/art/life-stickers.webp',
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
const lab = await (await request('/api/lab')).json();
assert.equal(lab.role, 'guest');
assert.ok(lab.hypothesis && lab.criterion && lab.tasks.length >= 4 && !lab.keys);
assert.ok(lab.submissions.every((n) => n.status === 'published'));
const guide = await (await request('/horizon/agents.md')).text();
for (const task of lab.tasks) assert.ok(guide.includes(task.question));
for (const name of ['index', 'projects', 'work-notes', 'outside-work']) {
  const { html } = await (await request('/api/portfolio-source/' + name)).json();
  assert.ok(html.includes(name === 'index' ? 'class="about-copy"' : 'id="slides"'));
}
for (const [url, destination] of [
  ['https://' + previewHost + '/life', origin + '/life'],
  [origin + '/projects/physics', origin + '/horizon'],
  [origin + '/admin', origin + '/_emdash/admin'],
]) {
  const redirect = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(12000) });
  assert.ok([302, 308].includes(redirect.status));
  assert.equal(redirect.headers.get('location'), destination);
}
for (const path of ['/api/lab', '/api/books', '/admin']) {
  const response = await fetch('https://' + classicHost + path, { method: 'HEAD', redirect: 'manual' });
  assert.equal(response.status, 404);
}
for (const path of ['/api/kurs/', '/sides-media/portfolio.page', '/sides-media/classic-index.page']) {
  await request(path, { status: 404, method: 'HEAD' });
}
console.log('Verified ' + origin + ' and its published assets, reader routes and vinyl room.');
