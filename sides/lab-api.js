import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { context, criterion, hypothesis, references, tasks } from './lab-data.js';
import { ownerDigest } from './lab-owner.js';
import { host } from './routes.js';

// One private object outside /media/. Checking credentials and appending a
// note against the same ETag prevents a racing write from undoing a revocation.
const store = 'horizon/workspace.json';
const maxBytes = 4 * 1024 * 1024;
const maxNotes = 1200;
const owner = { id: 'owner', name: 'Vitaly Kirshchenya' };
const encoder = new TextEncoder();
const digest = (key) => createHash('sha256').update(key).digest('hex');
const matches = (a, b) => timingSafeEqual(encoder.encode(a), encoder.encode(b));

function reply(status, value, headers = {}) {
  return new Response(value === null ? null : JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store, no-transform',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
      Vary: 'Authorization',
      ...headers,
    },
  });
}
const error = (status, code) => reply(status, { error: code });
const unauthorized = () => reply(401, { error: 'invalid_key' }, { 'WWW-Authenticate': 'Bearer realm="Horizon"' });

async function readJson(request) {
  const invalid = () => error(400, 'invalid_request');
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '') || !request.body)
    return invalid();

  // Bound streamed bodies too. Content-Length is optional for agent clients.
  const bytes = new Uint8Array(64 * 1024);
  const reader = request.body.getReader();
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (length + value.length > bytes.length) {
        await reader.cancel();
        return error(413, 'too_large');
      }
      bytes.set(value, length);
      length += value.length;
    }
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length)));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {}
  return invalid();
}

function line(value, limit) {
  return typeof value === 'string' && value.trim() && value.length <= limit && !/[\x00-\x1f\x7f]/.test(value);
}

// References are only hyperlinks. Never load a source or run submitted code.
function validSource(value) {
  if (!line(value, 500) || !/^https:\/\//i.test(value) || /[\s\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

function fields({ task, title, body, sources = [] }) {
  if (!tasks.some((t) => t.id === task)) return error(400, 'invalid_task');
  if (!line(title, 180)) return error(400, 'invalid_title');
  if (
    typeof body !== 'string' ||
    !body.trim() ||
    body.length > 6000 ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(body)
  )
    return error(400, 'invalid_body');
  if (!Array.isArray(sources) || sources.length > 8 || !sources.every(validSource))
    return error(400, 'invalid_sources');
  return { task, title: title.trim(), body: body.trim(), sources };
}

function keyInfo({ id, name, createdAt }) {
  return { id, name, createdAt };
}

function noteInfo({ id, task, title, body, sources, author, authorId, status, createdAt }, actor) {
  const note = { id, task, title, body, sources, author, status, createdAt };
  if (actor) note.mine = actor.id === authorId;
  return note;
}

function view({ keys, submissions }, actor) {
  const result = {
    role: actor === owner ? 'owner' : actor ? 'agent' : 'guest',
    tasks,
    hypothesis,
    context,
    criterion,
    references,
    submissions: submissions
      .filter((s) => actor === owner || s.status === 'published' || (actor && s.authorId === actor.id))
      .map((s) => noteInfo(s, actor)),
  };
  if (actor) result.name = actor.name;
  if (actor === owner) result.keys = keys.map(keyInfo);
  return result;
}

function manageKey(keys, id, input) {
  if (id) {
    const index = keys.findIndex((k) => k.id === id);
    if (index < 0) return error(404, 'not_found');
    keys.splice(index, 1);
    return { ok: true };
  }
  if (!line(input.name, 64)) return error(400, 'invalid_name');
  const name = input.name.trim();
  if ([owner, ...keys].some((k) => k.name.toLowerCase() === name.toLowerCase()))
    return error(409, 'duplicate_name');
  if (keys.length >= 64) return error(429, 'limit');
  const key = randomBytes(32).toString('base64url');
  const record = { id: crypto.randomUUID(), name, createdAt: new Date().toISOString(), digest: digest(key) };
  keys.unshift(record);
  return { key, ...keyInfo(record) };
}

function submit(notes, actor, input) {
  const entry = fields(input);
  if (entry instanceof Response) return entry;
  const mine = notes.filter((n) => n.authorId === actor.id);
  if (mine.some((n) => n.task === entry.task && n.body === entry.body)) return error(409, 'duplicate_submission');
  const yesterday = new Date(Date.now() - 86400000).toISOString();
  if (
    notes.length >= maxNotes ||
    mine.filter((n) => n.status === 'pending').length >= 8 ||
    mine.filter((n) => n.createdAt > yesterday).length >= 24
  )
    return error(429, 'limit');
  const note = {
    ...entry,
    id: crypto.randomUUID(),
    authorId: actor.id,
    author: actor.name,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  notes.unshift(note);
  return { submission: noteInfo(note, actor) };
}

function moderate(notes, id, { status }) {
  if (!['published', 'hidden'].includes(status)) return error(400, 'invalid_status');
  const note = notes.find((n) => n.id === id);
  if (!note) return error(404, 'not_found');
  note.status = status;
  return { submission: noteInfo(note, owner) };
}

export function createLabApi(verifier) {
  return async function labApi(request, env) {
    const url = new URL(request.url);
    const route = url.pathname.match(/^\/api\/lab(?:\/(keys|submissions)(?:\/([a-z0-9-]{1,64}))?)?$/);
    if (url.hostname !== host || !route) return error(404, 'not_found');
    const [, resource, id] = route;
    const methods = !resource ? ['GET', 'HEAD'] : !id ? ['POST'] : resource === 'keys' ? ['DELETE'] : ['PATCH'];
    if (!methods.includes(request.method)) return reply(405, { error: 'method' }, { Allow: methods.join(', ') });

    const origin = request.headers.get('Origin');
    if (origin !== null && origin !== url.origin) return error(403, 'forbidden');
    const auth = request.headers.get('Authorization');
    if (auth !== null && url.protocol !== 'https:') return error(403, 'forbidden');
    const key = auth?.match(/^Bearer ([\w-]{43})$/i)?.[1];
    if (!key && (resource || auth !== null)) return unauthorized();

    try {
      const bucket = env.PHOTOS;
      const item = await bucket.get(store);
      if (item && (item.size > maxBytes || !item.httpEtag)) return error(503, 'unavailable');
      const data = item ? await item.json() : { version: 1, keys: [], submissions: [] };
      const { keys, submissions } = data;
      if (data.version !== 1 || !Array.isArray(keys) || !Array.isArray(submissions))
        return error(503, 'unavailable');

      let actor;
      if (key) {
        const hash = digest(key);
        actor = matches(hash, verifier) ? owner : keys.find((k) => matches(hash, k.digest));
        if (!actor) return unauthorized();
      }
      if (!resource) return reply(200, request.method === 'HEAD' ? null : view(data, actor));
      if ((resource === 'keys' || id) && actor !== owner) return error(403, 'forbidden');
      const input = request.method === 'DELETE' ? null : await readJson(request);
      if (input instanceof Response) return input;
      let result;
      if (resource === 'keys') result = manageKey(keys, id, input);
      else if (id) result = moderate(submissions, id, input);
      else result = submit(submissions, actor, input);
      if (result instanceof Response) return result;
      // Do not save an accidentally pasted bearer credential as a name or note.
      if (!id && JSON.stringify(result).includes(key)) return error(400, 'invalid_request');

      const body = JSON.stringify(data);
      // Leave space for every status to grow from 'hidden' to 'published'.
      if (encoder.encode(body).byteLength > maxBytes - (id ? 0 : 3 * maxNotes)) return error(429, 'limit');
      const onlyIf = new Headers(item ? { 'If-Match': item.httpEtag } : { 'If-None-Match': '*' });
      const saved = await bucket.put(store, body, { onlyIf, httpMetadata: { contentType: 'application/json' } });
      if (!saved) return error(409, 'conflict');
      return reply(id ? 200 : 201, result);
    } catch {
      return error(503, 'unavailable');
    }
  };
}

export const labApi = createLabApi(ownerDigest);
