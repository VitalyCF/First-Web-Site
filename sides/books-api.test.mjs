import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createBooksApi } from './books-api.js';
import { host } from './routes.js';
import photos from '../src/worker.js';

const origin = 'https://' + host;
const base = origin + '/api/books';
const shelf = 'sides/books.json';
const sessions = 'sides/book-sessions.json';

// Each test has its own in-memory bucket and a fresh test-only key.
function fixture() {
  const key = randomBytes(32).toString('base64url');
  const api = createBooksApi(createHash('sha256').update(key).digest('hex'));
  const storage = new Map();
  let rev = 0;
  const bucket = {
    async get(path) {
      const current = storage.get(path);
      if (!current) return null;
      return { httpEtag: current.httpEtag, json: async () => JSON.parse(current.body) };
    },
    async put(path, body, { onlyIf }) {
      assert.ok([shelf, sessions].includes(path));
      const current = storage.get(path);
      if (onlyIf.has('If-Match')) {
        if (current?.httpEtag !== onlyIf.get('If-Match')) return null;
      } else {
        assert.equal(onlyIf.get('If-None-Match'), '*');
        if (current) return null;
      }
      const updated = { body, httpEtag: '"' + ++rev + '"' };
      storage.set(path, updated);
      return updated;
    },
  };
  const call = (path = '', { method = 'GET', data, cookie, etag, from = origin, raw, url = base } = {}) => {
    const headers = new Headers();
    if (cookie) headers.set('Cookie', cookie);
    if (etag) headers.set('If-Match', etag);
    if (from) headers.set('Origin', from);
    if (data !== undefined || raw !== undefined) headers.set('Content-Type', 'application/json');
    const req = new Request(url + path, { method, headers, body: raw ?? JSON.stringify(data) });
    return api(req, { PHOTOS: bucket });
  };
  const login = async () => {
    const result = await call('/session', { method: 'POST', data: { key } });
    assert.equal(result.status, 200);
    const set = result.headers.get('Set-Cookie');
    assert.match(
      set,
      /^__Host-sides-books=[a-f0-9]{64}; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict$/,
    );
    const cookie = set.split(';')[0];
    const session = storage.get(sessions).body;
    assert.ok(!session.includes(key) && !session.includes(cookie.split('=')[1]));
    assert.equal((await result.json()).owner, true);
    return { cookie, etag: result.headers.get('ETag') };
  };
  return { call, login, storage, bucket };
}

test('the public shelf starts with the published favorites and does not create data on read', async () => {
  const { call, storage } = fixture();
  const response = await call();
  const { books, owner } = await response.json();
  assert.equal(response.status, 200);
  assert.equal(owner, false);
  assert.deepEqual(
    books.map((b) => b.title),
    ['Dune', 'The Three-Body Problem', 'Hard to Be a God'],
  );
  assert.ok(books.every((b) => b.author && b.year === '' && b.note === ''));
  assert.match(response.headers.get('Cache-Control'), /no-store/);
  assert.match(response.headers.get('ETag'), /^".+"$/);
  assert.equal(response.headers.get('Set-Cookie'), null);
  const head = await call('', { method: 'HEAD' });
  assert.equal(head.body, null);
  assert.equal(head.headers.get('ETag'), response.headers.get('ETag'));
  assert.equal(storage.size, 0);
});

test('other hosts, cross-site requests, invalid credentials and non-owners cannot change books', async () => {
  const { call, storage } = fixture();
  const badLogin = { method: 'POST', data: { key: randomBytes(32).toString('base64url') } };
  assert.equal((await call('/session', badLogin)).status, 401);
  assert.equal((await call('/session', { ...badLogin, from: null })).status, 403);
  assert.equal((await call('', { url: 'https://sides.kirshchenya.com/api/books' })).status, 404);
  assert.equal((await call('/session/foo')).status, 404);
  assert.equal((await call('/session')).status, 405);
  assert.equal((await call('', { method: 'DELETE' })).status, 405);
  for (const [path, method] of [
    ['', 'POST'],
    ['/dune', 'PUT'],
    ['/dune', 'DELETE'],
  ]) {
    const result = await call(path, { method, cookie: '__Host-sides-books=' + 'f'.repeat(64) });
    assert.equal(result.status, 401);
  }
  assert.equal(storage.size, 0);
});

test('owner adds, edits and deletes while visitors see only saved, public book fields', async () => {
  const { call, login, storage } = fixture();
  const auth = await login();
  const data = {
    title: '  Test Book ',
    author: 'A. Writer',
    note: 'One\nTwo',
    year: '2019',
    id: 'dune',
    other: 42,
  };
  const first = await call('', { ...auth, method: 'POST', data });
  assert.equal(first.status, 200);
  const inserted = await first.json();
  const [{ id }] = inserted.books;
  assert.equal(inserted.owner, true);
  assert.equal(inserted.books.length, 4);
  assert.notEqual(id, data.id);
  assert.deepEqual(inserted.books[0], {
    id,
    title: 'Test Book',
    author: data.author,
    note: data.note,
    year: data.year,
  });
  const reader = await (await call()).json();
  assert.equal(reader.owner, false);
  assert.deepEqual(reader.books, inserted.books);
  const changed = await call('/' + id, {
    ...auth,
    method: 'PUT',
    etag: first.headers.get('etag'),
    data: { title: 'New' },
  });
  assert.equal(changed.status, 200);
  assert.deepEqual((await changed.json()).books[0], { id, title: 'New', author: '', year: '', note: '' });
  const removed = await call('/' + id, { ...auth, method: 'DELETE', etag: changed.headers.get('etag') });
  assert.equal(removed.status, 200);
  assert.equal((await removed.json()).books.length, 3);
  assert.deepEqual([...storage.keys()].sort(), [sessions, shelf].sort());
  for (const path of [shelf, sessions]) {
    const response = await photos.fetch(new Request(origin + '/media/' + path), {}, {});
    assert.equal(response.status, 404);
  }
});

test('the empty shelf stays empty across sign-in and reads', async () => {
  const { call, login } = fixture();
  const auth = await login();
  for (const book of (await (await call()).json()).books) {
    const result = await call('/' + book.id, { ...auth, method: 'DELETE' });
    assert.equal(result.status, 200);
    auth.etag = result.headers.get('etag');
  }
  await login();
  assert.deepEqual((await (await call()).json()).books, []);
});

test('expiry and logout invalidate only the matching owner session', async () => {
  const { call, login, storage } = fixture();
  const first = await login();
  const second = await login();
  assert.notEqual(first.cookie, second.cookie);
  const blocked = await call('/dune', { ...first, method: 'DELETE', from: 'https://sides.kirshchenya.com' });
  assert.equal(blocked.status, 403);
  const out = await call('/session', { ...first, method: 'DELETE' });
  assert.match(out.headers.get('Set-Cookie'), /Max-Age=0/);
  assert.equal((await out.json()).owner, false);
  assert.equal((await call('/dune', { ...first, method: 'DELETE' })).status, 401);
  assert.equal((await (await call('', second)).json()).owner, true);
  const item = storage.get(sessions);
  const active = JSON.parse(item.body);
  active[0].expires = 0;
  item.body = JSON.stringify(active);
  assert.equal((await (await call('', second)).json()).owner, false);
  assert.equal((await call('/dune', { ...second, method: 'DELETE' })).status, 401);
});

test('missing versions, malformed requests and invalid fields leave the shelf untouched', async () => {
  const { call, login, storage } = fixture();
  const auth = await login();
  const post = { ...auth, method: 'POST' };
  const data = { title: 'Example' };
  assert.equal((await call('', { ...post, data, etag: '' })).status, 428);
  assert.equal((await call('/missing', { ...auth, method: 'DELETE' })).status, 404);
  assert.equal((await call('', { ...post, raw: '{' })).status, 400);
  assert.equal((await call('', { ...post, raw: 'a'.repeat(16500) })).status, 413);
  for (const fields of [
    { title: ' ' },
    { title: 'a'.repeat(181) },
    { author: false },
    { year: '99' },
    { year: '9999' },
    { note: 'a'.repeat(1801) },
  ]) {
    const result = await call('', { ...post, data: { ...data, ...fields } });
    assert.equal(result.status, 400);
    assert.equal((await result.json()).error, 'invalid_' + Object.keys(fields)[0]);
  }
  assert.equal(storage.has(shelf), false);
});

test('R2 preconditions prevent lost updates on first and subsequent concurrent edits', async () => {
  const { call, login, bucket } = fixture();
  const auth = await login();
  for (const count of [3, 4]) {
    const etag = (await call()).headers.get('ETag');
    const write = (title) => call('', { ...auth, method: 'POST', etag, data: { title } });
    const results = await Promise.all([write('Alpha'), write('Beta')]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 412]);
    assert.equal((await write('Late edit')).status, 412);
    assert.equal((await (await call()).json()).books.length, count + 1);
  }
  bucket.get = async () => {
    throw new Error('test storage failure');
  };
  const failure = await call();
  assert.equal(failure.status, 503);
  assert.deepEqual(await failure.json(), { error: 'unavailable' });
});
