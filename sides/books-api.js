import { timingSafeEqual } from 'node:crypto';
import { ownerDigest } from './books-owner.js';
import { host } from './routes.js';

// Both objects live outside the allowlist of public /media/ keys. Guests can
// only read the book list, and a first read never creates or resets anything.
const shelfKey = 'sides/books.json';
const sessionsKey = 'sides/book-sessions.json';
const cookieName = '__Host-sides-books';
const lifetime = 30 * 24 * 60 * 60;
const favorites = [
  { id: 'dune', title: 'Dune', author: 'Frank Herbert', year: '', note: '' },
  { id: 'three-body', title: 'The Three-Body Problem', author: 'Liu Cixin', year: '', note: '' },
  { id: 'hard-to-be-a-god', title: 'Hard to Be a God', author: 'Arkady and Boris Strugatsky', year: '', note: '' },
];

const encoder = new TextEncoder();
async function digest(text) {
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function cookie(token) {
  return `${cookieName}=${token}; Path=/; Max-Age=${token ? lifetime : 0}; HttpOnly; Secure; SameSite=Strict`;
}

function save(bucket, path, value, previous) {
  // A concurrent save must fail even when both requests read the same object.
  const onlyIf = new Headers(previous ? { 'If-Match': previous.httpEtag } : { 'If-None-Match': '*' });
  return bucket.put(path, JSON.stringify(value), { onlyIf, httpMetadata: { contentType: 'application/json' } });
}

// Keep a single small file of session digests. Successful sign-ins retire old
// entries and rotating the owner key automatically invalidates prior sessions.
async function session(bucket, request, verifier, action) {
  const current = request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-sides-books=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!current && action !== 'login') return { owner: false };
  const token =
    action === 'login'
      ? Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')
      : '';
  const previous = current && (await digest(verifier + current));
  const next = token && (await digest(verifier + token));
  for (let attempt = 0; attempt < 3; attempt++) {
    const item = await bucket.get(sessionsKey);
    const now = Math.floor(Date.now() / 1000);
    const active = item ? (await item.json()).filter((s) => s.expires > now) : [];
    const owner = active.some((s) => s.id === previous);
    if (!action || (action === 'logout' && !owner)) return { owner };
    const updated = active.filter((s) => s.id !== previous);
    if (next) updated.unshift({ id: next, expires: now + lifetime });
    if (await save(bucket, sessionsKey, updated.slice(0, 12), item)) return { owner: Boolean(token), token };
  }
  throw new Error('Session store busy');
}

function respond(status, value, headers = {}) {
  return new Response(value === null ? null : JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store, no-transform',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
      Vary: 'Cookie',
      ...headers,
    },
  });
}
const error = (status, code) => respond(status, { error: code });

async function readJson(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '') || !request.body)
    return error(400, 'invalid_request');
  const bytes = new Uint8Array(16384);
  const reader = request.body.getReader();
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (length + value.length > bytes.length) {
      await reader.cancel();
      return error(413, 'too_large');
    }
    bytes.set(value, length);
    length += value.length;
  }
  try {
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length)));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {}
  return error(400, 'invalid_request');
}

function bookFields({ title, author = '', year = '', note = '' }) {
  const line = (s, max) => typeof s === 'string' && s.length <= max && !/[\x00-\x1f\x7f]/.test(s);
  if (!line(title, 180) || !title.trim()) return error(400, 'invalid_title');
  if (!line(author, 120)) return error(400, 'invalid_author');
  if (typeof year !== 'string' || (year && (!/^[1-9]\d{3}$/.test(year) || +year > new Date().getUTCFullYear())))
    return error(400, 'invalid_year');
  if (typeof note !== 'string' || note.length > 1800 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(note))
    return error(400, 'invalid_note');
  return { title: title.trim(), author: author.trim(), year, note: note.trim() };
}

export function createBooksApi(verifier) {
  return async function booksApi(request, env) {
    const { pathname, origin, hostname } = new URL(request.url);
    const match = pathname.match(/^\/api\/books(?:\/([a-z0-9-]{1,64}))?$/);
    if (hostname !== host || !match) return error(404, 'not_found');
    const id = match[1];
    const auth = id === 'session';
    const allowed = auth ? ['POST', 'DELETE'] : id ? ['PUT', 'DELETE'] : ['GET', 'HEAD', 'POST'];
    const method = request.method;
    if (!allowed.includes(method)) return respond(405, { error: 'method' }, { Allow: allowed.join(', ') });
    const read = method === 'GET' || method === 'HEAD';
    if (!read && request.headers.get('Origin') !== origin) return error(403, 'forbidden');

    try {
      const bucket = env.PHOTOS;
      if (auth && method === 'POST') {
        const input = await readJson(request);
        if (input instanceof Response) return input;
        if (
          typeof input.key !== 'string' ||
          !/^[\w-]{43}$/.test(input.key) ||
          !timingSafeEqual(encoder.encode(await digest(input.key)), encoder.encode(verifier))
        )
          return error(401, 'invalid_key');
      }

      const action = auth ? (method === 'POST' ? 'login' : 'logout') : null;
      const { owner, token } = await session(bucket, request, verifier, action);
      if (!read && !auth && !owner) return error(401, 'unauthorized');
      let item = await bucket.get(shelfKey);
      const version = () => item?.httpEtag || '"favorites-1"';
      const books = item ? await item.json() : [...favorites];
      if (!Array.isArray(books)) throw new Error('Invalid shelf');
      if (!read && !auth) {
        const expected = request.headers.get('If-Match');
        if (!expected) return error(428, 'missing_version');
        if (expected !== version()) return error(412, 'conflict');
        const index = books.findIndex((b) => b.id === id);
        if (id && index === -1) return error(404, 'not_found');
        if (method === 'DELETE') books.splice(index, 1);
        else {
          const input = await readJson(request);
          if (input instanceof Response) return input;
          const fields = bookFields(input);
          if (fields instanceof Response) return fields;
          if (id) books[index] = { id, ...fields };
          else books.unshift({ id: crypto.randomUUID(), ...fields });
        }
        item = await save(bucket, shelfKey, books, item);
        if (!item) return error(412, 'conflict');
      }
      const headers = { ETag: version() };
      if (auth) headers['Set-Cookie'] = cookie(token || '');
      return respond(200, method === 'HEAD' ? null : { books, owner }, headers);
    } catch {
      return error(503, 'unavailable');
    }
  };
}

export const booksApi = createBooksApi(ownerDigest);
