import test from 'node:test';
import assert from 'node:assert/strict';
import { globSync, readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { join } from 'node:path';

const base = 'public/vinyl';
const read = file => readFileSync(join(base, file), 'utf8');
const records = runInNewContext(read('collection.js') + ';catalog');

test('Vinyl appears in the main menu of the Astro layout, fallback pages and collection', () => {
  const shelf = join(base, 'index.html');
  for (const name of ['src/components/Layout.astro', ...globSync('src/content/*.html'), shelf]) {
    const html = readFileSync(name, 'utf8');
    const nav = html.match(/<nav\b[^>]*id="nav"[^>]*>[\s\S]*?<\/nav>/)?.[0] ?? '';
    const link = nav.match(/<a\b[^>]*href="\/vinyl\/"[^>]*>Vinyl<\/a>/)?.[0];
    assert.ok(link, name);
    if (name === shelf) assert.match(link, /aria-current="page"/);
  }
});

test('the Vinyl feature stays on Home and is absent from Outside Work', () => {
  for (const name of ['src/content/index.html', 'src/pages/index.astro']) {
    const card = readFileSync(name, 'utf8').match(/<a class="record-link"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? '';
    assert.match(card, /href="\/vinyl\/"/, name);
    assert.match(card, /<strong>Vinyl<\/strong>/, name);
  }
  for (const name of ['src/content/outside-work.html', 'src/pages/[section]/[...slug].astro']) {
    assert.doesNotMatch(readFileSync(name, 'utf8'), /class="record-link"/, name);
  }
});

test('Vinyl links home and uses the portfolio theme and mobile menu', () => {
  const html = read('index.html');
  assert.match(html, /<title>Vinyl\b/);
  assert.match(html, /<a class="brand" href="\/"/);
  assert.match(html, /<a class="home-link" href="\/"[^>]*>.*Home<\/a>/);
  assert.match(html, /href="\/outside-work"/);
  assert.match(html, /href="\/styles\.css"/);
  assert.match(html, /src="\/script\.js"/);
  assert.match(html, /<button\b[^>]*id="theme"/);
  assert.match(html, /<button\b[^>]*id="menu"/);
});

test('the vinyl room keeps its relative assets', () => {
  for (const m of read('index.html').matchAll(/(?:src|href)="([^/"#][^"]+)"/g)) {
    if (!m[1].startsWith('https:')) assert.ok(readFileSync(join(base,m[1])).length);
  }
  for (const m of read('room.css').matchAll(/url\(([^)]+)\)/g)) assert.ok(readFileSync(join(base,m[1])).length);
});

test('112 actual releases with unique jackets and no personal data or audio sources', () => {
  assert.equal(records.length,112);
  assert.equal(new Set(records.map(r=>r.key)).size,records.length);
  assert.equal(new Set(records.map(r=>r.artist+'|'+r.title)).size,records.length);
  assert.equal(new Set(records.map(r=>r.image)).size,records.length);
  assert.equal(readdirSync(join(base,'covers')).length,records.length);
  for (const file of readdirSync(base,{recursive:true})) {
    assert.doesNotMatch(file,/\.(?:heic|mp3|wav|flac|mp4|ogg|m4a|env)$/i);
  }
  assert.doesNotMatch(read('collection.js'),/drive\.google|IMG_|data:audio|access_token|refresh_token|client_secret|request_id/i);
  for (const r of records) {
    assert.match(r.key,/^[a-z0-9-]+$/);
    assert.ok(r.title && r.artist && r.genre);
    assert.ok(Number.isInteger(r.year) || (r.review && r.year===null));
    assert.match(r.image,/^covers\/[a-z0-9-]+\.(?:webp|svg|jpg|png)$/);
    assert.ok(readFileSync(join(base,r.image)).length>500);
    if (r.source) {
      const source = new URL(r.source);
      assert.equal(source.protocol, 'https:');
      assert.doesNotMatch(source.search, /srsltid=|utm_|request_id=/);
    }
  }
});

test('Electric Ladyland uses the UK sleeve and Nevermind uses the band archive artwork', () => {
  const hendrix = records.find(r => r.key === 'vinyl-2811');
  const nirvana = records.find(r => r.key === 'vinyl-2840');
  assert.equal(hendrix.image, 'covers/vinyl-2811-uk.jpg');
  assert.match(hendrix.source, /electric-ladyland-lp-original-uk-pressing/);
  assert.match(hendrix.detail, /UK sleeve/);
  assert.equal(nirvana.image, 'covers/vinyl-2840.png');
  assert.equal(nirvana.source, 'https://www.nirvana.com/releases-archive/nevermind/');
});

test('every release has a tracklist, verified sides have a source and only linked albums have streams', () => {
  assert.equal(records.filter(r=>r.spotify).length,86);
  assert.equal(records.filter(r=>r.sides.length>1).length,106);
  const tracks=records.flatMap(r=>r.sides.flat());
  assert.equal(tracks.length,1427);
  assert.equal(tracks.filter(t=>t.stream).length,1069);
  const kind=records.find(r=>r.key==='vinyl-2850');
  assert.equal(kind.title,'Kind');
  assert.equal(kind.sides[0][0].name,'I Just Wanted the Goods');
  assert.equal(kind.sides[1][0].name,'Bust This Town');
  assert.equal(kind.sides[1].at(-1).name,'Restless Mind');
  for (const r of records) {
    assert.ok([1,2,4].includes(r.sides.length));
    if(r.sides.length>1) assert.equal(new URL(r.edition).protocol,'https:');
    if(r.spotify) assert.match(r.spotify,/^https:\/\/open\.spotify\.com\/album\/[a-zA-Z0-9]{22}$/);
    for(const side of r.sides) {
      assert.ok(side.length);
      for (const t of side) {
        assert.ok(t.name.trim());
        if (r.spotify) assert.match(t.stream,/^https:\/\/open\.spotify\.com\/track\/[a-zA-Z0-9]{22}$/);
        else assert.equal(t.stream,undefined);
      }
    }
  }
});
