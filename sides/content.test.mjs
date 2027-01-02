import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadContent } from './content.mjs';
import media from '../media.json' with { type: 'json' };

test('both sides contain the full portfolio, photos and links', async () => {
  const { data, intro, photos } = await loadContent({ live: false });
  assert.deepEqual(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])), {
    work: 3,
    projects: 5,
    life: 13,
    cv: 5,
    awards: 3,
  });
  assert.equal(intro.match(/<p>/g).length, 3);
  assert.match(intro, /href="\/outside-work"/);
  assert.match(data.projects.find((e) => e.id === 'listening').html, /href="\/work-notes#practice"/);
  assert.match(data.projects.find((e) => e.id === 'wordcards').html, /https:\/\/app\.kirshchenya\.com\//);
  const research = data.projects[4];
  assert.equal(research.id, 'physics');
  assert.equal(research.title, 'Physics research');
  assert.match(research.html, /Under construction/);
  assert.match(
    data.life.find((e) => e.id === 'amsterdam-without-vices').html,
    /<h3>Daydreaming[\s\S]*<ul>[\s\S]*happy here!/,
  );
  for (const { id } of data.life) {
    const { src, alt, width, height, caption, thumb } = photos[id];
    assert.ok(alt && width && height && caption, id);
    assert.ok(media[src.slice(7)] && media[thumb.slice(7)], id);
    assert.notEqual(src, thumb);
  }
  assert.match(photos.fly.alt, /golden retriever/);
});

test('public sync reads the four published pages and sanitizes editorial HTML', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const { origin, pathname } = new URL(url);
    assert.equal(origin, 'https://kirshchenya.com');
    assert.equal(opts.redirect, 'error');
    const page = pathname === '/' ? 'index' : pathname.slice(1);
    const html = await readFile(new URL(`../src/content/${page}.html`, import.meta.url), 'utf8');
    return new Response(
      html.replace(
        'This is my personal site.',
        '<a href="javascript:alert(1)" onclick="alert(1)">New intro</a><script>alert(1)</script>',
      ),
    );
  });
  const { intro } = await loadContent({ live: true });
  assert.equal(mock.mock.callCount(), 4);
  assert.match(intro, /New intro/);
  assert.doesNotMatch(intro, /javascript:|onclick|<script|alert\(/);
});

test('a published physics project takes the place of the preview and keeps its editorial order', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    const page = new URL(url).pathname.slice(1) || 'index';
    const html = await readFile(new URL(`../src/content/${page}.html`, import.meta.url), 'utf8');
    const article = '<article id="physics"><h2>Published research</h2><p>First entry.</p></article>';
    return new Response(page === 'projects' ? html.replace(/<article /, article + '<article ') : html);
  });
  const { data } = await loadContent({ live: true });
  assert.equal(data.projects.length, 5);
  assert.deepEqual(data.projects[0], {
    id: 'physics',
    title: 'Published research',
    html: '<p>First entry.</p>',
  });
});

test('an explicit live sync fails visibly on error instead of silently publishing stale content', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  await assert.rejects(loadContent({ live: true }), /HTTP 503/);
});
