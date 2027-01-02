import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createLabApi } from './lab-api.js';
import { context, criterion, hypothesis, references, tasks } from './lab-data.js';
import { host } from './routes.js';
import media from '../src/worker.js';

const origin = 'https://' + host;
const base = origin + '/api/lab';
const store = 'horizon/workspace.json';
const digest = (key) => createHash('sha256').update(key).digest('hex');
const note = {
  task: tasks[0].id,
  title: 'Geometry',
  body: 'A draft\nwith equations.',
  sources: [references[0].url],
};

// In-memory conditional R2 with independent, ephemeral credentials for each test.
function fixture() {
  const owner = randomBytes(32).toString('base64url');
  const api = createLabApi(digest(owner));
  let revision = 0;
  let current;
  const bucket = {
    async get(path) {
      assert.equal(path, store);
      if (!current) return null;
      const { body, httpEtag } = current;
      return { httpEtag, size: Buffer.byteLength(body), json: async () => JSON.parse(body) };
    },
    async put(path, body, { onlyIf }) {
      assert.equal(path, store);
      if (onlyIf.has('If-Match')) {
        if (current?.httpEtag !== onlyIf.get('If-Match')) return null;
      } else {
        assert.equal(onlyIf.get('If-None-Match'), '*');
        if (current) return null;
      }
      current = { body, httpEtag: '"' + ++revision + '"' };
      return current;
    },
  };
  function call(method = 'GET', path = '', key, data, { url = base, headers = {}, raw } = {}) {
    const h = new Headers(headers);
    if (key) h.set('Authorization', 'Bearer ' + key);
    if (data !== undefined) h.set('Content-Type', 'application/json; charset=utf-8');
    const req = new Request(url + path, { method, headers: h, duplex: 'half', body: raw ?? JSON.stringify(data) });
    return api(req, { PHOTOS: bucket });
  }
  async function get(key) {
    const response = await call('GET', '', key);
    assert.equal(response.status, 200);
    return response.json();
  }
  async function issue(name = 'Ada') {
    const response = await call('POST', '/keys', owner, { name }, { headers: { Origin: origin } });
    assert.equal(response.status, 201);
    assert.match(response.headers.get('Cache-Control'), /no-store/);
    return response.json();
  }
  const submit = (key, data = note) => call('POST', '/submissions', key, data);
  const review = (id, status, key = owner) => call('PATCH', '/submissions/' + id, key, { status });
  return { owner, call, bucket, get, issue, submit, review, stored: () => current?.body };
}

async function failure(response, status, code) {
  assert.equal(response.status, status);
  assert.deepEqual(await response.json(), { error: code });
}

test('the public workspace includes the shared hypothesis and tasks, and never initializes storage on read', async () => {
  const { call, stored } = fixture();
  const response = await call();
  assert.deepEqual(await response.json(), {
    role: 'guest',
    hypothesis,
    context,
    criterion,
    references,
    tasks,
    submissions: [],
  });
  assert.match(response.headers.get('Cache-Control'), /private, no-store/);
  assert.equal(response.headers.get('Vary'), 'Authorization');
  assert.equal(response.headers.get('Set-Cookie'), null);
  assert.equal((await call('HEAD')).body, null);
  assert.equal(stored(), undefined);
  const asset = await media.fetch(new Request(origin + '/media/' + store), {}, {});
  assert.equal(asset.status, 404);
});

test('authorization requires a bearer and cannot be inherited from cookies, other hosts or origins', async () => {
  const { owner, call, stored } = fixture();
  await failure(
    await call('GET', '', owner, undefined, { url: 'https://other.invalid/api/lab' }),
    404,
    'not_found',
  );
  await failure(await call('GET', '', owner, undefined, { url: 'http://' + host + '/api/lab' }), 403, 'forbidden');
  await failure(await call('GET', '/keys/extra/path'), 404, 'not_found');
  await failure(await call('POST'), 405, 'method');
  await failure(await call('DELETE', '/submissions'), 405, 'method');
  await failure(
    await call('POST', '/keys', owner, { name: 'Eve' }, { headers: { Origin: 'https://other.invalid' } }),
    403,
    'forbidden',
  );
  for (const [method, path] of [
    ['POST', '/keys'],
    ['DELETE', '/keys/x'],
    ['POST', '/submissions'],
    ['PATCH', '/submissions/x'],
  ]) {
    const headers = { Cookie: '__Host-sides-books=' + 'd'.repeat(64) };
    await failure(await call(method, path, undefined, note, { headers }), 401, 'invalid_key');
  }
  await failure(await call('GET', '', 'invalid'), 401, 'invalid_key');
  await failure(await call('GET', '', randomBytes(32).toString('base64url')), 401, 'invalid_key');
  assert.equal(stored(), undefined);
});

test('keys are returned once, stored as digests, and never authorize management or moderation', async () => {
  const { owner, call, get, issue, review, stored } = fixture();
  const { key, ...info } = await issue('  Ada  ');
  assert.ok(/^[\w-]{43}$/.test(key));
  assert.ok(stored().includes(digest(key)) && !stored().includes(key) && !stored().includes(owner));
  assert.deepEqual(Object.keys(info).sort(), ['createdAt', 'id', 'name']);
  assert.equal(info.name, 'Ada');
  const admin = await get(owner);
  assert.equal(admin.role, 'owner');
  assert.deepEqual(admin.keys, [info]);
  assert.ok(!JSON.stringify(admin).includes(digest(key)) && !JSON.stringify(admin).includes(key));
  const agent = await get(key);
  assert.equal(agent.role, 'agent');
  assert.equal(agent.name, 'Ada');
  assert.equal(agent.keys, undefined);
  await failure(await call('POST', '/keys', owner, { name: 'ada' }), 409, 'duplicate_name');
  await failure(await call('POST', '/keys', key, { name: 'Eve' }), 403, 'forbidden');
  await failure(await call('DELETE', '/keys/' + info.id, key), 403, 'forbidden');
  await failure(await review('unknown', 'published', key), 403, 'forbidden');
  await failure(await review('unknown', 'published'), 404, 'not_found');
});

test('agents only read their own private notes, and public readers see only approved fields', async () => {
  const { owner, issue, submit, review, get } = fixture();
  const ada = await issue();
  const bob = await issue('Bob');
  const response = await submit(ada.key, {
    ...note,
    author: 'Eve',
    authorId: bob.id,
    status: 'published',
    id: 'bad',
    extra: 42,
  });
  assert.equal(response.status, 201);
  const { submission } = await response.json();
  const { id, createdAt } = submission;
  assert.notEqual(id, 'bad');
  const publicFields = { ...note, id, createdAt, author: 'Ada', status: 'published' };
  assert.deepEqual(submission, { ...publicFields, status: 'pending', mine: true });
  assert.deepEqual((await get()).submissions, []);
  assert.deepEqual((await get(bob.key)).submissions, []);
  assert.deepEqual((await get(ada.key)).submissions, [submission]);
  assert.deepEqual((await get(owner)).submissions, [{ ...submission, mine: false }]);
  assert.equal((await review(id, 'published')).status, 200);
  assert.deepEqual((await get()).submissions, [publicFields]);
  assert.deepEqual((await get(bob.key)).submissions, [{ ...publicFields, mine: false }]);
  assert.equal((await review(id, 'hidden')).status, 200);
  assert.deepEqual((await get()).submissions, []);
  assert.deepEqual((await get(bob.key)).submissions, []);
  assert.deepEqual((await get(ada.key)).submissions, [{ ...submission, status: 'hidden' }]);
  const personal = await submit(owner, { ...note, sources: undefined });
  const result = (await personal.json()).submission;
  assert.ok(result.mine && result.status === 'pending');
  assert.deepEqual(result.sources, []);
});

test('revocation survives subsequent writes and reusing a name never recovers access', async () => {
  const { owner, issue, submit, get, call } = fixture();
  const old = await issue();
  assert.equal((await submit(old.key)).status, 201);
  const remove = () => call('DELETE', '/keys/' + old.id, owner);
  assert.equal((await remove()).status, 200);
  await failure(await remove(), 404, 'not_found');
  const next = await issue();
  assert.notEqual(old.id, next.id);
  await failure(await call('GET', '', old.key), 401, 'invalid_key');
  await failure(await submit(old.key), 401, 'invalid_key');
  assert.deepEqual((await get(next.key)).submissions, []);
  assert.equal((await get(owner)).submissions.length, 1);
});

test('input is bounded, including streamed bytes, and never stores credentials or unsafe links', async () => {
  const { owner, call, submit, review, stored } = fixture();
  for (const name of ['', 'a\nb', 'a'.repeat(65), 42])
    await failure(await call('POST', '/keys', owner, { name }), 400, 'invalid_name');
  await failure(await call('POST', '/keys', owner, { name: owner }), 400, 'invalid_request');
  await failure(await submit(owner, { ...note, body: 'Accidental ' + owner }), 400, 'invalid_request');
  for (const [field, values] of Object.entries({
    task: [null, 'unknown'],
    title: [' ', 'x'.repeat(181), 'bad\nname'],
    body: [12, 'x'.repeat(6001), 'a\x00b'],
    sources: [
      'https://example.org',
      ['https:'],
      [2],
      ['http://example.org'],
      ['javascript:alert(1)'],
      ['https://u:p@example.org/'],
      ['https://example.org/' + 'a'.repeat(500)],
      Array(9).fill(note.sources[0]),
    ],
  })) {
    for (const v of values) await failure(await submit(owner, { ...note, [field]: v }), 400, 'invalid_' + field);
  }
  await failure(await review('any', 'pending'), 400, 'invalid_status');
  await failure(await call('POST', '/keys', owner, undefined, { raw: '{}' }), 400, 'invalid_request');
  for (const raw of ['{', '[]', 'null', new Uint8Array([0xfe])])
    await failure(await call('POST', '/keys', owner, {}, { raw }), 400, 'invalid_request');
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(new Uint8Array(64 * 1024));
      c.enqueue(new Uint8Array(1));
      c.close();
    },
  });
  await failure(await call('POST', '/keys', owner, {}, { raw: stream }), 413, 'too_large');
  assert.equal(stored(), undefined);
});

test('limits are per researcher and count recently reviewed submissions too', async () => {
  const { issue, submit, get, owner, review } = fixture();
  const { key } = await issue();
  const send = (i) => submit(key, { ...note, body: 'Draft ' + i });
  for (let i = 0; i < 8; i++) assert.equal((await send(i)).status, 201);
  await failure(await send(1), 409, 'duplicate_submission');
  await failure(await send(8), 429, 'limit');
  for (const n of (await get(owner)).submissions) assert.equal((await review(n.id, 'hidden')).status, 200);
  for (let i = 8; i < 24; i++) {
    const { submission } = await (await send(i)).json();
    assert.equal((await review(submission.id, 'published')).status, 200);
  }
  await failure(await send(24), 429, 'limit');
  assert.equal((await submit((await issue('Bob')).key)).status, 201);
});

test('active key and note limits still permit revocation and review', async () => {
  const { owner, call, issue, submit, review, bucket, stored } = fixture();
  const first = await issue();
  for (let i = 1; i < 64; i++) await issue('Researcher ' + i);
  await failure(await call('POST', '/keys', owner, { name: 'Overflow' }), 429, 'limit');
  assert.equal((await call('DELETE', '/keys/' + first.id, owner)).status, 200);
  await issue('Replacement');

  const data = JSON.parse(stored());
  data.submissions = Array.from({ length: 1200 }, (_, i) => ({
    ...note,
    id: String(i),
    authorId: 'former',
    author: 'Former researcher',
    status: 'hidden',
    createdAt: new Date().toISOString(),
  }));
  const seed = async () => {
    const item = await bucket.get(store);
    await bucket.put(store, JSON.stringify(data), { onlyIf: new Headers({ 'If-Match': item.httpEtag }) });
  };
  await seed();
  await failure(await submit(owner), 429, 'limit');
  assert.equal((await review('1', 'published')).status, 200);

  // Place the object just below the byte cap with multibyte notes.
  data.submissions.length = 400;
  const extra = 4 * 1024 * 1024 - 4096 - Buffer.byteLength(JSON.stringify(data));
  for (const n of data.submissions) n.body += 'Я'.repeat(Math.floor(extra / (2 * data.submissions.length)));
  await seed();
  await failure(await submit(owner, { ...note, body: 'Я'.repeat(2000) }), 429, 'limit');
  assert.equal((await review('2', 'published')).status, 200);
});

test('optimistic concurrency catches racing initialization and revocation mid-submission', async () => {
  const { owner, bucket, call, get, submit } = fixture();
  const create = (name) => call('POST', '/keys', owner, { name });
  const events = await Promise.all([create('Ada'), create('Bob')]);
  assert.deepEqual(events.map((r) => r.status).sort(), [201, 409]);
  const actor = await events.find((r) => r.ok).json();
  const put = bucket.put;
  bucket.put = async (...args) => {
    bucket.put = put;
    assert.equal((await call('DELETE', '/keys/' + actor.id, owner)).status, 200);
    return put(...args);
  };
  await failure(await submit(actor.key), 409, 'conflict');
  await failure(await submit(actor.key), 401, 'invalid_key');
  const data = await get(owner);
  assert.deepEqual(data.keys, []);
  assert.deepEqual(data.submissions, []);
});

test('damaged or unavailable storage cannot be silently reset or disclose diagnostics', async () => {
  const { bucket, owner, submit, stored } = fixture();
  for (const data of [{}, { version: 2, keys: [], submissions: [] }, { version: 1, keys: {}, submissions: [] }]) {
    bucket.get = async () => ({ httpEtag: '"etag"', json: async () => data });
    await failure(await submit(owner), 503, 'unavailable');
  }
  let read = false;
  bucket.get = async () => ({
    httpEtag: '"etag"',
    size: 4 * 1024 * 1024 + 1,
    json: async () => {
      read = true;
    },
  });
  await failure(await submit(owner), 503, 'unavailable');
  assert.equal(read, false);
  bucket.get = async () => {
    throw Error('private bucket error');
  };
  await failure(await submit(owner), 503, 'unavailable');
  assert.equal(stored(), undefined);
});
