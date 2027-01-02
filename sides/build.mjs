import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { tasks, hypothesis, criterion } from './lab-data.js';
import { sourcePages, classicAssets } from './source.mjs';
import { loadContent } from './content.mjs';
import { buildVinyl } from './vinyl.mjs';
import { iconHead } from './icons.js';

const base = fileURLToPath(new URL('.', import.meta.url));
const read = (name) => readFileSync(join(base, name), 'utf8');
const out = join(base, '../public/sides-media');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(base, 'art'), join(out, 'art'), { recursive: true });
buildVinyl(out);
function label(side) {
  const b = side === 'B',
    fill = b ? '#ffeecf' : '#ff5028',
    ink = b ? '#383635' : '#171614';
  return `<svg class="sd-label" viewBox="0 0 300 300" fill="${ink}" font-family="Sides,Arial,sans-serif">
  <circle cx="150" cy="150" r="150" fill="${fill}"/>
  <g stroke="currentColor" stroke-width="1.4" fill="none" opacity=".37"><circle cx="150" cy="150" r="142"/><circle cx="150" cy="150" r="50" opacity=".42"/></g>
  <path id="sd-title${side}" d="M29 150a121 121 0 1 1 242 0" fill="none"/>
  <path id="sd-press${side}" d="M19 150a131 131 0 1 0 262 0" fill="none"/>
  <g text-anchor="middle" font-weight="680" font-size="15" letter-spacing="3">
   <text><textPath href="#sd-title${side}" startOffset="50%">VITALY KIRSHCHENYA</textPath></text>
   <text><textPath href="#sd-press${side}" startOffset="50%">${b ? 'OUTSIDE WORK' : 'WORK'}  ·  AMSTERDAM</textPath></text>
  </g>
  <g font-size="14" font-weight="750" text-anchor="middle">
   <text x="64" y="156">VK–01</text>
   <text x="236" y="156">33⅓</text>
   <text x="150" y="115" font-size="84" font-weight="810">${side}</text>
   <use href="#sd-vk" x="125" y="201" width="50" height="28"/>
  </g>
  <circle cx="150" cy="150" r="13" fill="#12110f"/><circle cx="150" cy="151.5" r="9.5" fill="var(--paper)"/>
 </svg>`;
}
const heights = [
  4, 8, 14, 10, 6, 13, 21, 28, 18, 8, 13, 16, 10, 6, 8, 18, 21, 13, 6, 10, 16, 20, 10, 6, 4, 9, 13, 6, 4,
];
const wave = heights
  .map(
    (height, i) =>
      '<i style="height:' + height + 'px;animation-delay:-' + ((i * 0.37) % 1.21).toFixed(2) + 's"></i>',
  )
  .join('');

const markup = read('main.html')
  .replace('<!-- work print -->', () => read('work.svg'))
  .replace('<!-- life stickers -->', () => read('life.svg'))
  .replace('<!-- dog -->', () => read('fly.svg'))
  .replace('<!-- wave -->', wave)
  .replace('<!-- label-A -->', label('A'))
  .replace('<!-- label-B -->', label('B'));

// Local checks stay offline. Deployments read the canonical public pages,
// never authenticated sessions, draft entries, or a copy of the database.
const synced = process.env.SIDES_LIVE === 'auto' || process.env.SIDES_LIVE === '1';
const { published, archive, moved } = await sourcePages(synced);
const library = await loadContent({ source: published });
for (const [name, html] of Object.entries(archive)) {
  writeFileSync(join(out, 'classic-' + name + '.page'), html);
}
for (const [name, contents] of await classicAssets(moved)) {
  writeFileSync(join(out, name + '.page'), contents);
}
const questions = tasks.map(({ id, question }) => '- `' + id + '` · ' + question).join('\n');
const brief = ['## Working draft', hypothesis, criterion, '## Questions', questions].join('\n\n');
writeFileSync(
  join(out, 'agents.page'),
  read('agents.md').replace('<!-- Questions -->', () => brief),
);
const catalog = JSON.parse(
  read('../public/vinyl/collection.js')
    .replace(/^const catalog\s*=\s*/, '')
    .replace(/;\s*$/, ''),
);
library.records = catalog.map(({ artist, title, key, image, year, sides }) => ({
  artist,
  title,
  key,
  image,
  year,
  tracks: sides
    .flat()
    .map((song) => song.name)
    .join(' '),
}));
const payload = JSON.stringify(library).replaceAll('<', '\\u003c');

const js = await build({
  entryPoints: [join(base, 'main.js')],
  outdir: out,
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  entryNames: 'listen-[hash]',
  write: false,
});
const script = js.outputFiles[0];
writeFileSync(script.path, script.contents);
const style = ['layout.css', 'main.css', 'scale.css', 'fly.css', 'books.css', 'portrait.css', 'lab.css']
  .map(read)
  .join('\n');
writeFileSync(join(out, 'sides.css'), style);
const portfolio = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vitaly Kirshchenya — Side A / Side B</title>
<meta property="og:title" content="Vitaly Kirshchenya — Side A / Side B">
<meta name="theme-color" content="#f8f7f3">
<meta name="description" content="Work, projects, stories and records from Vitaly Kirshchenya in Amsterdam.">
${iconHead}
<link rel="preload" href="/sides-media/art/Inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/sides-media/sides.css">
<script type="module" src="/sides-media/${basename(script.path)}"></script>
</head><body>
<noscript><p>Enable JavaScript to turn the record, or <a href="https://classic.kirshchenya.com/">visit the original site</a>.</p></noscript>
${markup}
<script type="application/json" id="library">${payload}</script>
</body></html>`;
writeFileSync(join(out, 'portfolio.page'), portfolio);
const horizon = portfolio
  .replaceAll('Vitaly Kirshchenya — Side A / Side B', 'Beyond the Horizon — Vitaly Kirshchenya')
  .replace(
    'Work, projects, stories and records from Vitaly Kirshchenya in Amsterdam.',
    'Could our Universe be the expanding interior of a black hole? Explore the hypothesis and contribute a research note.',
  )
  .replace(
    '</head>',
    `<link rel="alternate" type="application/json" href="/api/lab" title="Research workspace">
<link rel="alternate" type="text/markdown" href="/horizon/agents.md" title="Agent guide"></head>`,
  )
  .replace(
    /<noscript>.*?<\/noscript>/,
    `<noscript><style>#vk-sides{display:none}</style>
    <h1>Beyond the Horizon</h1><p>Working draft</p><p>${hypothesis}</p><p>${criterion}</p>
    <a href="/horizon/agents.md">Research questions and agent guide</a> ·
    <a href="/api/lab">Published results (JSON)</a></noscript>`,
  );
writeFileSync(join(out, 'horizon.page'), horizon);
console.log(
  'Side A / Side B built with',
  library.records.length,
  'records and',
  Object.keys(library.photos).length,
  'photos.',
);
