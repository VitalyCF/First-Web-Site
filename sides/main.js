import { mountLab } from './lab.js';
import { mountPortrait, mountJournal } from './portrait.js';
import { hypothesis, tasks } from './lab-data.js';
import { mountFly } from './fly.js';
import { mountBooks } from './books.js';
import { createScore } from './music.js';
import { mountScale } from './scale.js';
import { drawVinyl } from './vinyl.js';
import { paths, route } from './routes.js';

function mountSides(root, { data, photos, intro: about, records }) {
  const get = (sel) => root.querySelector(sel);
  const make = (tag, cls, txt) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt != null) el.textContent = txt;
    return el;
  };
  const btn = (cls, txt, go) => {
    const b = make('button', cls, txt);
    b.type = 'button';
    if (go) b.dataset.go = go;
    return b;
  };
  const icon = (id = 'arrow') => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    svg.setAttribute('aria-hidden', 'true');
    use.setAttribute('href', '#sd-' + id);
    svg.append(use);
    return svg;
  };
  const plain = (html) => new DOMParser().parseFromString(html, 'text/html').body.textContent;
  const pad = (x) => String(x).padStart(2, '0');
  const home = get('.sd-home'),
    tracks = get('.sd-tracks'),
    reader = get('.sd-reader'),
    intro = get('.sd-intro');
  const deck = get('.sd-table');
  const record = get('.sd-record'),
    turn = get('.sd-turn'),
    sound = get('.sd-sound');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const groups = {
    cv: 'Experience & CV',
    work: 'Work journal',
    projects: 'Projects',
    awards: 'Awards',
    vinyl: 'Vinyl collection',
    life: 'About me',
    journal: 'Journal',
    horizon: 'Beyond the Horizon',
    books: 'Bookshelf',
    'fly-cut': 'Through Fly’s eyes',
    index: 'Index',
    home: 'Home',
  };
  const sides = {
    A: ['cv', 'work', 'projects', 'awards'],
    B: ['life', 'journal', 'vinyl', 'books', 'horizon'],
  };
  const entries = new Map();
  for (const [group, items] of Object.entries(data)) {
    items.forEach((v, n) => {
      const text = [v.company, v.date, plain(v.html)].filter(Boolean).join(' ');
      entries.set(v.id, { ...v, group, n, text });
    });
  }
  const title = (id) => (Object.hasOwn(groups, id) ? groups[id] : entries.get(id)?.title);
  const legal = (id) => Object.hasOwn(groups, id) || entries.has(id);
  const sideOf = (id) => ([...sides.B, 'fly-cut'].includes(entries.get(id)?.group || id) ? 'B' : 'A');
  let side = 'A',
    page = 'home',
    query = '',
    slide = 0,
    bookId,
    cleanup;
  const urlFor = (id, s = side) => {
    if (id === 'home') return s === 'A' ? '/' : '/life';
    if (id === 'life') return '/about';
    if (id === 'index' && s === 'B') return '/search?side=B';
    if (Object.hasOwn(paths, id)) return paths[id];
    return paths[entries.get(id).group] + '/' + id;
  };
  const other = () => (side === 'A' ? 'B' : 'A');
  // Park the artwork upright on pause. On a flip, the reverse starts upright
  // and has a moment to settle before the music moves it.
  function park() {
    if (home.hidden || motion.matches) return;
    for (const disc of record.querySelectorAll('.sd-spin')) {
      const matrix = getComputedStyle(disc).transform;
      if (matrix !== 'none')
        disc.animate([{ transform: matrix }, { transform: 'rotate(0deg)' }], {
          duration: 560,
          easing: 'cubic-bezier(.27,.5,.28,1)',
        });
    }
  }
  const playing = createScore((on) => {
    if (!on) park();
    root.classList.toggle('sd-playing', on);
    sound.setAttribute('aria-pressed', String(on));
    sound.querySelector('use').setAttribute('href', on ? '#sd-pause' : '#sd-play');
    get('.sd-now').textContent = (on ? 'Pause' : 'Play') + ' Side ' + side;
  });
  sound.onclick = () => {
    try {
      if (!(window.AudioContext || window.webkitAudioContext)) throw Error();
      playing.toggle();
    } catch {
      get('.sd-now').textContent = 'Audio unavailable';
      sound.disabled = true;
    }
  };
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Amsterdam',
    hour: '2-digit',
    minute: '2-digit',
  });
  function tick() {
    if (!root.isConnected) return;
    get('time').textContent = clock.format(Date.now());
    setTimeout(tick, 60020 - (Date.now() % 60000));
  }
  tick();

  // Keep the reflections stationary while the label and the picture turn beneath them.
  // Let the page respond to the first tap before drawing the fine grooves.
  // Article and bookshelf visits need neither canvas.
  const surfaces = new Map([
    ['A', ['.sd-black canvas', 'work']],
    ['B', ['.sd-colour canvas', 'life']],
  ]);
  let queued = false;
  function prepareSurface() {
    if (queued || !surfaces.size || page !== 'home') return;
    queued = true;
    const paint = () => {
      queued = false;
      if (page !== 'home') return;
      const next = surfaces.has(side) ? side : other();
      const [selector, print] = surfaces.get(next);
      drawVinyl(get(selector), print);
      surfaces.delete(next);
      prepareSurface();
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(paint, { timeout: 850 });
    else setTimeout(paint, 80);
  }
  let phase = 0,
    frame = 0,
    direction = 1,
    drag = null;
  const target = () => (side === 'A' ? 0 : 1);
  function pose(p) {
    phase = p;
    const lift = Math.sin(p * Math.PI);
    turn.style.transform =
      'translate3d(0,' +
      -lift * 2.7 +
      '%,' +
      lift * 50 +
      'px) rotateZ(' +
      -direction * lift * 9 +
      'deg) rotateY(' +
      direction * p * 180 +
      'deg) rotateX(' +
      lift * 5 +
      'deg)';
  }
  function settle(instant) {
    cancelAnimationFrame(frame);
    frame = 0;
    const from = phase,
      to = target();
    if (instant || motion.matches || from === to) {
      pose(to);
      return;
    }
    const start = performance.now(),
      duration = 290 + Math.abs(to - from) * 610;
    function step(now) {
      const x = Math.min(1, Math.max(0, (now - start) / duration));
      pose(from + (to - from) * (0.5 - 0.5 * Math.cos(Math.PI * x)));
      frame = x < 1 ? requestAnimationFrame(step) : 0;
    }
    frame = requestAnimationFrame(step);
  }
  function flip(to = other()) {
    go('home', to);
  }
  get('.sd-flip').onclick = () => flip();
  for (const b of root.querySelectorAll('.sd-select button')) b.onclick = () => flip(b.dataset.side);
  const stage = get('.sd-fly-stage');
  const fly = mountFly(stage);
  get('.sd-dog').onclick = () => go('fly-cut');
  record.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    record.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, active: false };
  };
  record.onpointermove = (e) => {
    if (!e.isPrimary || !drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.active && Math.abs(dx) > 7 && Math.abs(dx) > Math.abs(dy)) {
      drag.active = true;
      cancelAnimationFrame(frame);
      direction = Math.sign(dx) * (side === 'A' ? 1 : -1);
    }
    if (!drag.active || motion.matches) return;
    const p = Math.min(1, Math.abs(dx) / (record.clientWidth * 0.68));
    pose(side === 'A' ? p : 1 - p);
  };
  record.onpointerup = (e) => {
    if (!drag || !e.isPrimary) return;
    const { x, y, active } = drag;
    drag = null;
    const dx = e.clientX - x;
    if (active) {
      if (Math.abs(dx) > Math.min(70, record.clientWidth * 0.16)) flip();
      else settle(false);
    } else if (Math.hypot(dx, e.clientY - y) < 9) flip();
  };
  record.onpointercancel = () => {
    drag = null;
    settle(false);
  };
  record.onclick = (e) => {
    if (!e.detail) flip();
  };
  function row(list, no, label, id, extra, href) {
    const el = make('a', 'sd-row'),
      name = make('span', 'sd-name', label);
    el.href = href || urlFor(id);
    if (!href && id !== 'vinyl') el.dataset.go = id;
    if (extra) name.append(make('small', '', extra));
    el.append(make('span', 'sd-no', no), name, icon());
    if (id === 'horizon') {
      const orbit = icon('orbit');
      orbit.classList.add('sd-orbit');
      name.after(orbit);
      el.setAttribute('aria-label', label + ' · Black hole cosmology research');
    }
    if (id === 'vinyl' && !href) {
      const covers = make('span', 'sd-sleeves');
      covers.setAttribute('aria-hidden', 'true');
      for (const i of [0, Math.floor(records.length / 2), records.length - 1]) {
        const img = make('img');
        img.src = '/vinyl/' + records[i].image;
        img.alt = '';
        covers.append(img);
      }
      name.after(covers);
    }
    list.append(el);
    return el;
  }
  function cue(i) {
    if (i !== null) deck.style.setProperty('--pick', 0.91 - (i * 0.405) / (sides[side].length - 1));
    deck.classList.toggle('sd-cue', i !== null);
  }
  function drawHome() {
    intro.querySelector('p').textContent =
      side === 'A'
        ? 'I lead a sales team at Cloudflare in Amsterdam. Here’s what I’m learning along the way.'
        : 'I collect records with Anna, play guitar and share a sofa with Fly, our golden retriever.';
    tracks.replaceChildren();
    tracks.setAttribute('aria-label', 'Side ' + side + ' tracks');
    sides[side].forEach((id, i) => {
      const track = row(tracks, side + (i + 1), title(id), id);
      track.onpointerenter = (e) => {
        if (e.pointerType === 'mouse') cue(i);
      };
      track.onpointerleave = track.onblur = () => cue(null);
      track.onfocus = () => {
        if (track.matches(':focus-visible')) cue(i);
      };
    });
  }
  function listing(list, items, search = false) {
    items.forEach((item, i) => {
      const entry = entries.get(item.id);
      const line = row(
        list,
        search ? sideOf(item.id) + pad(entry.n + 1) : pad(i + 1),
        item.title,
        item.id,
        search ? groups[entry.group] : entry.topic,
      );
      if (photos[item.id]?.thumb) {
        const thumb = make('img', 'sd-thumb');
        thumb.alt = '';
        thumb.loading = 'lazy';
        thumb.src = photos[item.id].thumb;
        thumb.onerror = () => thumb.remove();
        line.firstChild.after(thumb);
      }
    });
  }
  function index(body) {
    const input = make('input', 'sd-search');
    input.type = 'search';
    input.maxLength = 120;
    input.placeholder = 'Search both sides';
    input.setAttribute('aria-label', input.placeholder);
    input.value = query;
    const results = make('div', 'sd-results'),
      contact = make('div', 'sd-tools-contacts');
    contact.append(get('.sd-nav .sd-network').cloneNode(true));
    body.append(input, results, contact);
    let books = [];
    const controller = new AbortController();
    cleanup = () => controller.abort();
    fetch('/api/books', { signal: controller.signal, credentials: 'omit' })
      .then((response) => (response.ok ? response.json() : null))
      .then((value) => {
        if (!controller.signal.aborted && value?.books?.length) {
          books = value.books;
          if (query.trim()) refresh();
        }
      })
      .catch(() => {}); // Journal and vinyl search still work offline.
    function refresh() {
      results.replaceChildren();
      const q = query.toLowerCase().trim();
      if (!q) {
        for (const [s, ids] of Object.entries(sides)) {
          results.append(make('h3', 'sd-tag', s === 'A' ? 'Side A  /  Work' : 'Side B  /  Life'));
          const group = make('div');
          results.append(group);
          ids.forEach((id, i) => row(group, s + (i + 1), title(id), id));
        }
      } else {
        const match = [...entries.values()].filter((e) =>
          (e.title + ' ' + e.text + ' ' + (e.topic || '')).toLowerCase().includes(q),
        );
        const groupsFound = [...sides.A, ...sides.B, 'fly-cut'].filter((id) => {
          const keywords =
            id === 'horizon'
              ? ['physics research black holes', hypothesis, ...tasks.map((task) => task.title)].join(' ')
              : id === 'life'
                ? plain(about)
                : '';
          return (groups[id] + ' ' + keywords).toLowerCase().includes(q);
        });
        for (const id of groupsFound) row(results, '›', groups[id], id);
        listing(results, match, true);
        const volumes = books.filter((b) =>
          [b.title, b.author, b.note, b.year].join(' ').toLowerCase().includes(q),
        );
        if (volumes.length) {
          results.append(make('h3', 'sd-tag', 'Bookshelf  /  ' + volumes.length));
          for (const book of volumes) {
            const link = row(
              results,
              book.year || 'B4',
              book.title,
              'books',
              book.author,
              paths.books + '/' + book.id,
            );
            link.dataset.go = 'books';
            link.dataset.book = book.id;
          }
        }
        const albums = records.filter((r) =>
          [r.artist, r.title, r.tracks, r.year].join(' ').toLowerCase().includes(q),
        );
        if (albums.length) {
          results.append(make('h3', 'sd-tag', 'Vinyl  /  ' + albums.length));
          for (const r of albums) {
            const item = row(results, String(r.year), r.title, 'vinyl', r.artist, '/vinyl/#record/' + r.key);
            const cover = make('img', 'sd-thumb');
            cover.src = '/vinyl/' + r.image;
            cover.alt = '';
            cover.loading = 'lazy';
            item.firstChild.after(cover);
          }
        }
        if (!results.childElementCount)
          results.append(make('p', 'sd-empty', 'No matches. Try “Anna” or “Cloudflare”.'));
      }
    }
    input.oninput = () => {
      query = input.value;
      refresh();
      save();
    };
    refresh();
  }
  function articleBody(html) {
    const body = make('div', 'sd-prose');
    // All editorial HTML is sanitized in content.mjs at build time.
    body.innerHTML = html;
    for (const link of body.querySelectorAll('a[href^="/"]')) {
      const next = fromUrl(new URL(link.href));
      if (next && next.page !== 'home') link.dataset.go = next.page;
    }
    return body;
  }
  function resume(body) {
    const top = make('div', 'sd-position');
    top.append(
      make('strong', '', 'Vitaly Kirshchenya'),
      make('p', '', 'Senior Sales Manager at Cloudflare · Amsterdam, NL'),
    );
    body.append(top);
    for (const role of data.cv) {
      const job = make('details', 'sd-job');
      const summary = make('summary');
      const heading = make('h3');
      heading.append(
        make('span', 'sd-job-date', role.date),
        make('span', 'sd-job-title', role.title),
        make('span', 'sd-job-company', role.company),
      );
      summary.append(heading);
      job.append(summary, articleBody(role.html));
      body.append(job);
    }
    const print = btn('sd-light', 'Print / Save PDF');
    print.onclick = () => window.print();
    get('.sd-headtools').append(print);
    row(body, 'A4', groups.awards, 'awards');

    // Print every role, then restore the reader's selection, even on cancel.
    const folded = new Set();
    function beforePrint() {
      for (const job of body.querySelectorAll('.sd-job:not([open])')) {
        folded.add(job);
        job.open = true;
      }
    }
    function afterPrint() {
      for (const job of folded) job.open = false;
      folded.clear();
    }
    window.addEventListener('beforeprint', beforePrint);
    window.addEventListener('afterprint', afterPrint);
    return () => {
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
    };
  }
  function recognition(body) {
    data.awards.forEach(({ title, html }, i) => {
      const section = make('section', 'sd-award');
      section.append(make('span', 'sd-no', pad(i + 1)), make('h3', '', title), articleBody(html));
      body.append(section);
    });
    row(body, 'A1', groups.cv, 'cv');
  }
  function album(body) {
    const image = make('div', 'sd-photo'),
      bar = make('div', 'sd-pages');
    image.setAttribute('role', 'img');
    const prev = btn('sd-prev'),
      next = btn('sd-next'),
      label = make('span');
    prev.append(icon());
    next.append(icon());
    prev.setAttribute('aria-label', 'Previous illustration');
    next.setAttribute('aria-label', 'Next illustration');
    const captions = ['Upside down', 'Five more minutes', 'Found my ball', 'One more throw?'];
    const descriptions = [
      'Fly asleep on his back, with his teeth peeking out in a grin.',
      'Fly curled up on his bed, belly up, paws folded against his chest.',
      'Fly running through the autumn grass with a pink ball.',
      'Fly in the sun, tongue out, waiting for another throw.',
    ];
    const advance = (d) => {
      slide = (slide + d + 4) % 4;
      image.style.backgroundPosition = (slide % 2 ? '100%' : '0%') + ' ' + (slide < 2 ? '0%' : '100%');
      image.setAttribute('aria-label', 'Illustration. ' + descriptions[slide]);
      label.textContent = captions[slide] + ' · ' + (slide + 1) + '/4';
      if (d) save();
    };
    let x;
    image.onpointerdown = (e) => {
      x = e.clientX;
      image.setPointerCapture(e.pointerId);
    };
    image.onpointerup = (e) => {
      if (Math.abs(e.clientX - x) > 28) advance(e.clientX < x ? 1 : -1);
    };
    prev.onclick = () => advance(-1);
    next.onclick = () => advance(1);
    bar.append(prev, label, next);
    body.append(image, bar);
    advance(0);
  }
  function story(body, entry) {
    if (['fly', 'fly-cut'].includes(page)) {
      const fly = page === 'fly-cut';
      const change = btn(
        'sd-light',
        fly ? 'Read Vitaly’s version' : 'Read Fly’s version',
        fly ? 'fly' : 'fly-cut',
      );
      if (entries.has('fly')) get('.sd-headtools').append(change);
      if (fly) {
        album(body);
        body.append(
          articleBody(
            '<p>Vitaly was worried I’d wake him up early. Now he’s the one waking me up. Sometimes before noon.</p><p>He moves to the sofa. I follow him. He thinks I want to cuddle. I just need him to stop moving so I can finish my nap.</p>',
          ),
        );
        return;
      }
    }
    if (page === 'music') {
      const scene = make('div', 'sd-scene');
      body.append(scene);
      cleanup = mountScale(scene);
    }
    if (photos[page]) {
      const { src, alt, width, height, caption } = photos[page];
      const fig = make('figure', 'sd-frame'),
        link = make('a');
      link.href = src;
      link.target = '_blank';
      link.rel = 'noopener';
      const photo = make('img', 'sd-still');
      Object.assign(photo, { alt, width, height, src, decoding: 'async' });
      photo.onerror = () => fig.remove();
      link.append(photo);
      fig.append(link);
      if (caption) fig.append(make('figcaption', '', caption));
      body.append(fig);
    }
    if (entry.group === 'cv') {
      body.append(make('p', 'sd-job-meta', [entry.company, entry.date].filter(Boolean).join(' · ')));
    }
    body.append(articleBody(entry.html));
    if (['music', 'anna'].includes(page)) row(body, 'B3', groups.vinyl, 'vinyl');
    if (page === 'music') row(body, 'B4', groups.books, 'books');
    const next = data[entry.group][entry.n + 1],
      nav = make('nav', 'sd-end');
    if (next) row(nav, 'Next', next.title, next.id);
    row(nav, 'All', groups[entry.group], entry.group);
    body.append(nav);
  }
  function drawReader() {
    const heading = make('div', 'sd-reading-title'),
      tools = make('div', 'sd-headtools');
    const back = btn('sd-back', 'Back');
    back.prepend(icon());
    back.onclick = goBack;
    const sideLabel = side === 'A' ? 'Side A  /  Work' : 'Side B  /  Life';
    const current = entries.get(page);
    tools.append(back);
    heading.append(tools);
    if (page !== 'index') heading.append(make('p', 'sd-tag', sideLabel));
    heading.append(make('h2', '', current?.title || title(page)));
    const body = make('div', 'sd-body');
    reader.append(heading, body);
    if (page === 'index') index(body);
    else if (page === 'books') {
      cleanup = mountBooks(body, tools, {
        bookId,
        select(id) {
          if (id === bookId) return;
          bookId = id;
          history.replaceState(history.state, '', id ? paths.books + '/' + id : paths.books);
        },
      });
    } else if (page === 'life') {
      cleanup = mountPortrait(body, tools, { intro: about, stories: data.life, photos, row, articleBody });
    } else if (page === 'journal') {
      cleanup = mountJournal(body, tools, { stories: data.journal, photos, row, articleBody });
    } else if (page === 'horizon') cleanup = mountLab(body, tools);
    else if (page === 'cv') cleanup = resume(body);
    else if (page === 'awards') recognition(body);
    else if (data[page]) listing(body, data[page]);
    else story(body, current);
  }
  function animate(node, delay = 0) {
    if (motion.matches) return;
    node.getAnimations().forEach((a) => {
      if (a.id === 'sd-enter') a.cancel();
    });
    node.animate(
      [
        { opacity: 0, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'none' },
      ],
      { id: 'sd-enter', duration: 460, delay, easing: 'cubic-bezier(.15,.7,.25,1)', fill: 'backwards' },
    );
  }
  function render(swapped = false, instant = false) {
    cleanup?.();
    cleanup = null;
    drag = null;
    cue(null);
    const onHome = page === 'home';
    if (swapped && playing.isPlaying()) park();
    root.dataset.side = side;
    home.hidden = !onHome;
    reader.hidden = onHome;
    reader.replaceChildren();
    stage.hidden = side !== 'B' || !onHome;
    fly.setActive(!stage.hidden);
    document.querySelector('meta[name=theme-color]').content = side === 'A' ? '#f8f7f3' : '#faf1e3';
    document.title =
      (onHome
        ? 'Side ' + side + ' · ' + (side === 'A' ? 'Work' : 'Life')
        : entries.get(page)?.title || title(page)) + ' — Vitaly Kirshchenya';
    get('.sd-index').setAttribute('aria-expanded', String(page === 'index'));
    get('.sd-index path').setAttribute(
      'd',
      page === 'index' ? 'M4 4l16 16M4 20 20 4' : 'M2 8.5h20M2 15.5h20',
    );
    for (const b of root.querySelectorAll('.sd-select button'))
      b.setAttribute('aria-pressed', String(b.dataset.side === side));
    record.setAttribute('aria-label', 'Flip record to Side ' + other());
    playing.setSide(side);
    if (!sound.disabled)
      get('.sd-now').textContent = (playing.isPlaying() ? 'Pause' : 'Play') + ' Side ' + side;
    settle(instant || !onHome);
    if (onHome) {
      drawHome();
      prepareSurface();
      if (!instant) {
        animate(intro, swapped ? 125 : 0);
        animate(tracks, swapped ? 210 : 50);
      }
    } else {
      drawReader();
      if (!instant) animate(reader);
    }
    if (!instant)
      get('.sd-status').textContent =
        'Side ' + side + ' · ' + (onHome ? (side === 'A' ? 'Work' : 'Life') : title(page));
  }

  // Keep native back/forward, direct article URLs, and the original # links.
  function fromUrl(url) {
    const target = route(url);
    if (!target) return null;
    const item = entries.get(target.item);
    if (target.page === 'books') return { page: 'books', side: 'B', bookId: target.item };
    if (item && (item.group === target.page || (target.page === 'life' && item.group === 'journal'))) {
      return { page: item.id, side: sideOf(item.id) };
    }
    return { page: target.page, side: target.side || sideOf(target.page) };
  }
  function save() {
    history.replaceState(
      { ...history.state, query, slide, y: scrollY, focus: document.activeElement?.dataset.go },
      '',
    );
  }
  function show(target, initial = false) {
    const old = side;
    page = target.page;
    bookId = target.bookId;
    side = target.side;
    const state = history.state;
    query = state?.query || '';
    slide = state?.slide || 0;
    render(old !== side, initial);
    window.scrollTo(0, state?.y || 0);
    if (initial) return;
    let focus =
      state?.focus &&
      [...root.querySelectorAll('[data-go]')].find((b) => b.dataset.go === state.focus && b.offsetWidth);
    if (!focus && page === 'index') focus = get('.sd-search');
    if (!focus && page !== 'home') focus = get('.sd-back');
    if (!focus && page === 'home' && document.activeElement === document.body)
      focus = get('.sd-select [aria-pressed=true]');
    if (focus) focus.focus({ preventScroll: true });
  }
  function go(id, to, book) {
    if (!legal(id)) return;
    if (id === 'index' && id === page) return goBack();
    const next = { page: id, side: to || (['index', 'home'].includes(id) ? side : sideOf(id)), bookId: book };
    const url = book ? paths.books + '/' + book : urlFor(id, next.side);
    if (page === id && next.side === side) {
      settle(false);
      return;
    }
    save();
    if (['fly', 'fly-cut'].includes(page) && ['fly', 'fly-cut'].includes(id)) {
      history.replaceState({ inside: history.state?.inside }, '', url);
    } else history.pushState({ inside: true }, '', url);
    show(next);
  }
  function goBack() {
    if (history.state?.inside) return history.back();
    const group = entries.get(page)?.group;
    const target = { page: group || 'home', side };
    history.replaceState({}, '', urlFor(target.page));
    show(target);
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (!b || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
      return;
    e.preventDefault();
    go(b.dataset.go, undefined, b.dataset.book);
  });
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || root.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && page !== 'home') {
      goBack();
      return;
    }
    if (page !== 'home' || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      flip();
    }
  });
  history.scrollRestoration = 'manual';
  const current = () => fromUrl(new URL(location.href)) || { page: 'home', side: 'A' };
  show(current(), true);
  window.addEventListener('popstate', () => show(current()));
}
mountSides(document.getElementById('vk-sides'), JSON.parse(document.getElementById('library').textContent));
