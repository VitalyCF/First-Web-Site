import { classicHost, host, previewHost, route } from './routes.js';
import { classicFiles } from './classic.js';
import { iconAliases } from './icons.js';
import { booksApi } from './books-api.js';
import { labApi } from './lab-api.js';
import media from '../src/worker.js';

const vinylPaths = new Set(['/vinyl', '/vinyl/', '/vinyl/index.html']);
const missing = () => new Response('Not found', { status: 404 });
const readOnly = () => new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
const classic = new Map([
  ['/', 'index'],
  ['/projects', 'projects'],
  ['/outside-work', 'outside-work'],
  ['/work-notes', 'work-notes'],
  ['/vinyl/', 'vinyl'],
]);

async function assetPage(request, env, name, archive = false) {
  const url = new URL('/sides-media/' + name + '.page', request.url);
  const asset = await env.ASSETS.fetch(new Request(url));
  if (asset.status !== 200) return missing();
  const headers = new Headers(asset.headers);
  const guide = name === 'agents';
  const type = guide
    ? 'text/markdown'
    : name.endsWith('.css')
      ? 'text/css'
      : name.endsWith('.js')
        ? 'text/javascript'
        : 'text/html';
  headers.set('Content-Type', type + '; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (archive || guide) headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (archive) headers.set('X-Portfolio-Archive', 'classic');
  else headers.set('X-Portfolio', 'sides');
  return new Response(request.method === 'HEAD' ? null : asset.body, { headers });
}

function archivePage(url, request, env) {
  const path = url.pathname;
  const canonical =
    path === '/vinyl/'
      ? path
      : path
          .replace(/\.html$/, '')
          .replace(/^\/index$/, '/')
          .replace(/\/$/, '') || '/';
  if (classic.has(canonical)) {
    if (canonical !== path) return Response.redirect(new URL(canonical + url.search, url), 308);
    return assetPage(request, env, 'classic-' + classic.get(path), true);
  }
  const deep = path.match(/^\/(work-notes|outside-work|projects)\/([a-z0-9_-]+)\/?$/i);
  if (deep) return Response.redirect(new URL('/' + deep[1] + '#' + deep[2], url), 308);
  if (/^\/(?:fonts\/|vinyl\/|favicon\.svg$|styles\.css$|(?:carousel|script)\.js$)/.test(path)) {
    return env.ASSETS.fetch(request);
  }
  return missing();
}

// The archive and former preview never dispatch to EmDash or to a private API.
// On the primary, unmatched paths continue to the existing editorial Worker.
export function portfolioResponse(url, request, env, ctx) {
  const path = url.pathname;
  const read = ['GET', 'HEAD'].includes(request.method);
  const archive = url.hostname === classicHost;
  const main = url.hostname === host;
  if (url.hostname === previewHost) {
    if (!read) return readOnly();
    if (path.startsWith('/api/') || path === '/admin' || path.startsWith('/_emdash')) return missing();
    url.host = host;
    url.protocol = 'https:';
    return Response.redirect(url, 308);
  }
  if (main && iconAliases.has(path)) {
    if (!read) return readOnly();
    const target = new URL(iconAliases.get(path), url);
    return env.ASSETS.fetch(new Request(target, request));
  }
  if (path === '/favicon.svg') return env.ASSETS.fetch(request);
  if (path === '/sides-media' || path.startsWith('/sides-media/')) {
    if (!main || !/\.(css|js|webp|ttf|woff2|svg|txt|png|ico|webmanifest)$/.test(path)) return missing();
    return read ? env.ASSETS.fetch(request) : readOnly();
  }
  if (classicFiles.has(path)) {
    if (!archive) return env.ASSETS.fetch(request);
    return read ? assetPage(request, env, classicFiles.get(path), true) : readOnly();
  }
  if (!main && !archive) {
    if (vinylPaths.has(path)) return env.ASSETS.fetch(request);
    return;
  }
  if (main) {
    if (path === '/api/books' || path.startsWith('/api/books/')) return booksApi(request, env);
    if (path === '/api/lab' || path.startsWith('/api/lab/')) return labApi(request, env);
  }
  if (archive && !read) return readOnly();
  if (path.startsWith('/media/')) return media.fetch(request, env, ctx);
  if (path === '/robots.txt') {
    const rules = archive
      ? 'Disallow: /'
      : 'Disallow: /_emdash/\nDisallow: /admin\nDisallow: /api/\nAllow: /api/lab$';
    return new Response(request.method === 'HEAD' ? null : 'User-agent: *\n' + rules + '\n');
  }
  if (vinylPaths.has(path) && path !== '/vinyl/') {
    url.pathname = '/vinyl/';
    return Response.redirect(url, 308);
  }
  if (archive) return archivePage(url, request, env);
  if (path === '/horizon/agents.md') return read ? assetPage(request, env, 'agents') : readOnly();
  if (path !== '/vinyl/' && !route(url)) return;
  if (!read) return readOnly();
  if (/^\/(?:side-)?projects\/physics\/?$/.test(path))
    return Response.redirect(new URL('/horizon' + url.search, url), 308);
  if (path === '/vinyl/') return assetPage(request, env, 'room');
  return assetPage(request, env, route(url)?.page === 'horizon' ? 'horizon' : 'portfolio');
}
