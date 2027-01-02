import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { iconHead } from './icons.js';

// Keep the room's viewport calculations, catalog, audio and #record/<key> router
// intact. Only the surrounding portfolio navigation changes on the portfolio.
const header = `<header class="mast">
  <div class="wrap bar">
    <a class="brand" href="/" aria-label="Vitaly Kirshchenya, home">
      <svg viewBox="0 0 62 35" aria-hidden="true"><path d="M0 1h10.3l7.2 21.3L24.6 1h10.5L22.4 34h-10zM37.1 1h9.5v13L54.5 1h11L54 16.8 66.6 34h-12l-8-13.2V34h-9.5z" transform="scale(.913 1)"/></svg>
    </a>
    <nav aria-label="Record side">
      <a href="/" aria-label="Side A, Work"><span>A</span>Work</a>
      <a href="/life" aria-label="Side B, Life" aria-current="true"><span>B</span>Life</a>
    </nav>
    <a class="return" href="/life" aria-label="Back to Life">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12H4M11 5l-7 7 7 7"/></svg>
      <span>Back to Life</span>
    </a>
  </div>
</header>`;

const css = `@font-face{font-family:Inter;src:url(/fonts/Inter.woff2) format('woff2');font-weight:100 900;font-display:swap}
:root{
  --paper:#faf1e3;--ink:#3e312b;--muted:#756056;--line:#633d2842;--accent:#983a1b;
  font-family:Inter,Arial,sans-serif;color-scheme:light;scroll-padding-top:var(--mast-height)
}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink)}
button,a{color:inherit;font:inherit;cursor:pointer}
a{text-decoration:none}
a:hover,summary:hover{color:var(--accent)}
:is(a,button,summary):focus-visible{outline:2px solid var(--accent);outline-offset:3px}
p{line-height:1.58;margin:0}
h1,h2,h3{margin:0}
h2{font-size:clamp(24px,2.25vw,34px);letter-spacing:-.058em;font-weight:535;line-height:1.18}
.wrap{width:min(88%,1400px);margin-inline:auto}
.skip{position:fixed;transform:translateY(-150%);padding:10px;background:var(--ink);color:var(--paper);z-index:30}
.skip:focus{transform:none}
.mast{position:sticky;top:0;z-index:10;background:var(--paper);letter-spacing:-.03em}
.bar{display:grid;grid-template-columns:1fr auto 1fr;min-height:var(--mast-height);align-items:center;font-weight:550;font-size:clamp(14px,1.08vw,18px)}
.mast a{display:flex;align-items:center;gap:8px;min-height:44px}
.brand{justify-self:start}
.brand svg{fill:currentColor;stroke:none;width:clamp(55px,4.4vw,76px);height:auto}
.mast nav{display:flex;border:1px solid var(--line);border-radius:50px;padding:4px}
.mast nav a{justify-content:center;width:clamp(106px,8vw,133px);border-radius:32px}
.mast nav span{display:grid;place-items:center;width:1.75em;height:1.75em;line-height:1;border:1px solid var(--line);font-size:.84em;border-radius:50%;font-weight:650}
.mast [aria-current]{background:var(--ink);color:white}
.mast [aria-current] span{background:#d3572f;border-color:transparent}
.return{justify-self:end;min-width:44px;justify-content:center}
.home-link{white-space:nowrap}
@media(max-width:620px){
  .brand svg{width:clamp(43px,10.6vw,55px)}
  .mast nav a{width:clamp(79px,23vw,103px);font-size:clamp(13px,3.8vw,14px);gap:6px}
  .return{margin-right:-10px}
  .return span{display:none}
}
@media(max-height:450px) and (aspect-ratio > 11/10){
  .mast nav{padding:1px}
  .brand svg{width:44px}
}`;

export function buildVinyl(outDir) {
  const source = new URL('../public/vinyl/', import.meta.url);
  const html = readFileSync(new URL('index.html', source), 'utf8')
    .replace(
      '<meta name="theme-color" content="#f7f6f2">',
      '<meta name="theme-color" content="#faf1e3">',
    )
    .replace('<link rel="icon" href="/favicon.svg">', iconHead)
    .replace('href="/styles.css"', 'href="/sides-media/vinyl.css"')
    .replace('<script src="/script.js"></script>', '')
    .replace(/<header class="mast">[\s\S]*?<\/header>/, header)
    .replace('class="home-link" href="/"', 'class="home-link" href="/life"')
    .replace('</svg>Home</a>', '</svg>Side B</a>');
  if (!html.includes(iconHead) || !html.includes(header) || html.includes('/script.js') || html.includes('/styles.css')) {
    throw new Error('Review the portfolio navigation in public/vinyl/index.html');
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'vinyl.css'), css);
  writeFileSync(join(outDir, 'room.page'), html);
}
