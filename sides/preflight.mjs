// Wrangler's noninteractive custom domain registration can replace a DNS
// record. Only add an unused name, or keep our own previously deployed site.
import { lookup } from 'node:dns/promises';
import { classicHost as host } from './routes.js';
const exists = await lookup(host).catch((error) => {
  if (error.code === 'ENOTFOUND') return null;
  throw error;
});
if (exists) {
  const page = await fetch('https://' + host + '/', {
    method: 'HEAD',
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  });
  if (page.headers.get('X-Portfolio-Archive') !== 'classic') {
    throw new Error('Review existing host before adding ' + host);
  }
}
