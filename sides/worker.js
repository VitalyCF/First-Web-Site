import { host, route } from './routes.js';
import { booksApi } from './books-api.js';
import media from '../src/worker.js';

const vinylPaths = new Set(['/vinyl', '/vinyl/', '/vinyl/index.html']);
const missing = () => new Response('Not found', { status: 404 });

// The bookshelf has its own owner session. Other preview routes stay read-only.
// Never forward requests to the CMS, journal, or portfolio API.
export async function serveSides(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (url.hostname !== host) return missing();
  if (path === '/api/books' || path.startsWith('/api/books/')) return booksApi(request, env);
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  if (path.startsWith('/media/')) return media.fetch(request, env, ctx);
  if (path === '/robots.txt') return new Response(request.method === 'GET' ? 'User-agent: *\nDisallow: /\n' : null);
  if (path.startsWith('/sides-media/')) {
    if (!/\.(css|js|webp|ttf|woff2|svg|txt)$/.test(path)) return missing();
    return env.ASSETS.fetch(request);
  }

  if (vinylPaths.has(path) && path !== '/vinyl/') {
    url.pathname = '/vinyl/';
    return Response.redirect(url, 308);
  }
  if (path !== '/vinyl/' && !route(url)) return missing();
  url.pathname = path === '/vinyl/' ? '/sides-media/room.page' : '/sides-media/portfolio.page';
  url.search = '';
  const asset = await env.ASSETS.fetch(new Request(url));
  if (asset.status !== 200) return missing();
  const headers = new Headers(asset.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('X-Portfolio-Preview', 'sides');
  return new Response(request.method === 'HEAD' ? null : asset.body, { headers });
}

// All other requests keep the original portfolio / goals dispatch.
export function previewResponse(url, request, env, ctx) {
  if (url.hostname === host) return serveSides(request, env, ctx);
  if (url.pathname === '/sides-media' || url.pathname.startsWith('/sides-media/')) return missing();
  // These were assets-first before the new hostname was added.
  if (vinylPaths.has(url.pathname)) return env.ASSETS.fetch(request);
}
