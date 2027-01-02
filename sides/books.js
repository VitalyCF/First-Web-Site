const ns = 'http://www.w3.org/2000/svg';
const node = (name, cls, text) => {
  const el = document.createElement(name);
  if (cls) el.className = 'bk-' + cls;
  if (text) el.textContent = text;
  return el;
};

const icons = {
  search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
  shelf: '<path d="M3 19V5h4v14zm6 0V5h4v14zm9 0-3.5-13 3.9-1 3.4 13z"/>',
  list: '<path d="M3 5.5h2m4 0h12M3 12h2m4 0h12M3 18.5h2m4 0h12"/>',
  left: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  right: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  link: '<path d="m9 15 6-6m-5.8.8L6 13a4 4 0 0 0 5.7 5.7l3-3m-5.5-7.5 3.2-3.1a4 4 0 0 1 5.7 5.7l-3.2 3.1"/>',
};
function icon(kind) {
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'bk-icon');
  svg.innerHTML = icons[kind];
  return svg;
}
function button(label, action, cls = 'action', glyph) {
  const el = node('button', cls);
  el.type = 'button';
  if (glyph) el.append(icon(glyph));
  if (cls === 'icon-button') {
    el.title = label;
    el.setAttribute('aria-label', label);
  } else el.append(label);
  el.onclick = action;
  return el;
}

const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const palettes = [
  ['#25424c', '#fae6c1', '#ec985b'],
  ['#c5c6ab', '#253738', '#a53d2b'],
  ['#78393d', '#ffeccc', '#d7a672'],
  ['#f0d7b6', '#372e28', '#c75a38'],
  ['#30415a', '#f7e6bf', '#92b4b6'],
  ['#3b5440', '#fff2c8', '#d7ae5d'],
];

// Original jacket artwork. Only static geometry goes into SVG markup.
// All text, including titles and notes from the owner, uses DOM text nodes.
const jackets = {
  dune: {
    title: 'Dune',
    ink: '#fff3ce',
    paper: '#cb4e25',
    description:
      'On Arrakis, a substance found in the desert makes travel between the stars possible. Control of a single planet could decide the fate of an empire.',
    art: () => `
      <circle cx="173" cy="233" r="90" fill="#ffe1a0"/>
      <g fill="none" stroke="#ffe8ac" stroke-width=".65">
      ${repeat(10, (i) => `<circle cx="173" cy="233" r="${96 + i * i * 0.77}"/>`)}</g>
      <path d="M0 266Q59 263 134 211Q226 252 300 236V450H0" fill="#ec8631"/>
      <path d="M0 270Q62 259 134 211Q92 254 62 282L0 301Z" fill="#b0441c"/>
      <path d="M0 279Q170 295 243 234Q261 239 300 263V450H0" fill="#efb95a"/>
      <path d="M0 279Q170 295 243 234Q132 309 182 369L0 363Z" fill="#c44716"/>
      <path d="M0 291Q121 265 177 306T300 301V450H0" fill="#ec7429"/>
      <path d="M0 312C115 263 163 337 300 334V450H0" fill="#a73217"/>
      <path d="M0 380Q97 321 177 331Q255 339 300 293V450H0" fill="#e79337"/>
      <g stroke="#ffdea0" stroke-width=".9" fill="none">
      ${repeat(15, (i) => `<path d="M0 ${381 + i * 3}Q97 ${321 + i * 1.6} 177 ${331 + i * 2.7}Q255 ${339 + i * 2.3} 300 ${293 + i * 2.8}"/>`)}
      </g>
      <path d="M0 323C54 310 116 376 300 352V450H0" fill="#842717"/>
      <path d="M0 415Q126 378 228 363T300 340V450H0" fill="#421f1a"/>
      <g fill="#301b1b"><circle cx="192" cy="348" r="2"/><path d="M192 349l-4 12h8l-1-8 12 3-13-7z"/></g>`,
  },
  'three-body': {
    title: 'The Three-Body Problem',
    ink: '#fbe8bc',
    paper: '#102738',
    description:
      'A message sent from Earth reaches a civilization struggling to predict the movements of its three suns.',
    art: () => `
      <g fill="#fff9d2">${repeat(108, (i) => `<circle cx="${(17 + i * 223) % 301}" cy="${(83 + i * i * 157) % 449}" r="${0.32 + (i % 5) / 6}"/>`)}</g>
      <g fill="none" stroke="#a8b7b1" stroke-width="1.1">
      ${[-56, 7, 67].map((a) => `<ellipse cx="153" cy="270" rx="148" ry="78" transform="rotate(${a} 153 270)"/>`).join('')}
      </g>
      <g fill="none" stroke="#fbaa64" stroke-width=".8">${repeat(7, (i) => `<circle cx="174" cy="264" r="${49 + i * 4}"/>`)}</g>
      <circle cx="174" cy="264" r="46" fill="#e66238"/><circle cx="164" cy="267" r="40" fill="#a83c31"/>
      <g fill="none" stroke="#d0d5b9" stroke-width=".6">${repeat(7, (i) => `<circle cx="76" cy="192" r="${23 + i * 3}"/>`)}</g>
      <circle cx="76" cy="192" r="20" fill="#f3d09a"/><circle cx="81" cy="196" r="15" fill="#d29564"/>
      <circle cx="248" cy="346" r="14" fill="#97d3cc"/>
      <g stroke="#6b949d" stroke-width=".8" fill="none">
      ${repeat(18, (i) => `<path d="M0 ${390 + i * 4}Q145 ${344 + i * 4} 300 ${397 + i * 4}"/>`)}
      ${repeat(22, (i) => `<path d="M${i * 35 - 216} 450L${i * 14} ${366 + Math.pow(i - 10, 2) * 0.25}"/>`)}
      </g>`,
  },
  'hard-to-be-a-god': {
    title: 'Hard to Be a God',
    ink: '#31282b',
    paper: '#ebd9b8',
    description:
      'On a distant planet, an observer from Earth lives among medieval nobles. His orders forbid him from changing the course of history.',
    art: () => `
      <circle cx="152" cy="258" r="90" fill="#b34532"/>
      <g fill="#f5e1b5">${repeat(16, (i) => `<path d="M${76 + i * 10} ${280 + ((i * 17) % 47)}l5-25 5 26v43h-10z"/>`)}</g>
      <path d="M0 217l80 69 37-29 54 46 58-38 35 15 36-49v219H0Z" fill="#ad9171"/>
      ${repeat(
        3,
        (j) => `<g fill="${['#7f685c', '#534245', '#292328'][j]}">
      ${repeat(16, (i) => `<path d="M${i * 21} ${287 + j * 37 - ((i * 41 + j * 13) % 37)}l11 -${((i * 11 + j * 5) % 21) + 8} 11 ${((i * 11 + j * 5) % 21) + 8}v180h-22z"/>`)}</g>`,
      )}
      <g fill="#292328">
      ${[
        [42, 301],
        [76, 279],
        [114, 327],
        [188, 305],
        [212, 265],
        [227, 250],
        [250, 297],
      ]
        .map(
          ([x, y]) => `
      <path transform="translate(${x} ${y})" d="M-1-82h2l1 28 9 48h3v7h-5v180H-9V1h-5v-7h4l8-47zM0-74l13 3-13 5z"/>
      <path transform="translate(${x} ${y})" d="M-4 6h2v12h-2zm5 0h2v12H1z" fill="#ecd29b"/>`,
        )
        .join('')}
      <path d="M0 345L107 395L300 338V450H0Z"/>
      <path d="M126 206q13-8 18 2 4-10 15-9-11 5-15 13-7-7-18-6zm39-19q9-4 12 2 3-8 11-7-10 4-11 10-5-5-12-5z"/>
      </g>`,
  },
};

function abstractArt(seed, [, ink, accent]) {
  const dark = `<circle fill="${accent}" cx="185" cy="255" r="73"/>`;
  if (seed % 3 === 0)
    return (
      dark +
      `<g fill="none" stroke="${ink}" stroke-width="1.6">
    ${repeat(28, (i) => `<ellipse cx="150" cy="283" rx="115" ry="${32 + i * 2}" transform="rotate(${i * 5} 150 283)"/>`)}</g>`
    );
  if (seed % 3 === 1)
    return (
      dark +
      `<g fill="${ink}">
    ${repeat(12, (i) => `<path d="M0 ${388 - i * 13}h${82 + i * 13}v6H0z"/>`)}</g>`
    );
  return `<path fill="${accent}" d="M70 400V274a85 85 0 1 1 170 0v126Z"/>
    <g fill="none" stroke="${ink}" stroke-width="2">
    ${repeat(16, (i) => `<path d="M${i * 6} 390V280a98 98 0 0 1 196 0v110"/>`)}</g>`;
}

function cover(book) {
  const jacket = Object.hasOwn(jackets, book.id) && jackets[book.id].title === book.title ? jackets[book.id] : null;
  let seed = 0;
  for (const char of book.title) seed = (seed * 31 + char.codePointAt(0)) >>> 0;
  const colors = palettes[seed % palettes.length];
  const el = node('span', 'cover');
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--binding', jacket?.paper || colors[0]);
  el.style.setProperty('--type', jacket?.ink || colors[1]);
  if (jacket) el.dataset.edition = book.id;
  const art = document.createElementNS(ns, 'svg');
  art.setAttribute('viewBox', '0 0 300 450');
  art.innerHTML = jacket ? jacket.art() : abstractArt(seed, colors);
  const title = node('span', 'name', book.title);
  if (jacket === jackets['three-body']) title.textContent = 'The\nThree-Body\nProblem';
  if (!jacket) title.style.fontSize = Math.max(6, Math.min(16, 54 / Math.sqrt(book.title.length))) + 'cqw';
  const by = node('span', 'by', book.author);
  if (book.author.length > 26) by.classList.add('bk-long');
  el.append(art, title, by);
  return el;
}

const problems = {
  invalid_key: 'The key didn’t match. Please paste the full bookshelf key.',
  invalid_title: 'Add a title of up to 180 characters.',
  invalid_year: 'Choose a four-digit year up to this year.',
  invalid_author: 'Use up to 120 characters for the author.',
  invalid_note: 'Use up to 1,800 characters for your notes.',
  too_large: 'This entry is too large to save.',
  forbidden: 'Please open the shelf in its own browser tab and try again.',
};
const label = (b) => [b.title, b.author].filter(Boolean).join(' · ');
const searchable = (s) => s.toLowerCase().replace(/[-—–]/g, ' ');

export function mountBooks(body, tools, options = {}) {
  const reader = body.closest('.sd-reader');
  reader.classList.add('sd-books');
  const controller = new AbortController();
  const manage = button('Manage', () => login(), 'manage', 'lock');
  manage.hidden = true;
  tools.append(manage);
  const quote = node('p', 'quote', 'When I settle in with a book, it’s usually science fiction.');
  tools.parentElement.append(quote);
  const toolbar = node('div', 'toolbar'),
    count = node('span', 'count'),
    filters = node('div', 'filters'),
    results = node('div', 'results');
  const search = node('input', 'search');
  search.type = 'search';
  search.placeholder = 'Search';
  search.setAttribute('aria-label', 'Search books and notes');
  search.maxLength = 180;
  search.oninput = () => render();
  search.onkeydown = (e) => {
    if (e.key === 'Escape' && search.value) e.stopPropagation();
  };
  const searchBox = node('label', 'find');
  searchBox.append(icon('search'), search);
  const shelf = button('Shelf view', () => view(false), 'icon-button', 'shelf');
  const list = button('List view', () => view(true), 'icon-button', 'list');
  const add = button('Add book', () => edit(), 'primary', 'plus');
  add.hidden = true;
  count.setAttribute('role', 'status');
  count.textContent = 'Loading…';
  filters.append(searchBox, shelf, list);
  filters.hidden = true;
  toolbar.append(count, add, filters);
  const modal = node('dialog', 'dialog');
  modal.setAttribute('aria-labelledby', 'bk-title');
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') e.stopPropagation();
  });
  modal.addEventListener('cancel', (e) => {
    if (pending) e.preventDefault();
  });
  modal.onclick = (e) => {
    if (e.target !== modal || pending) return;
    const rect = modal.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
      modal.close();
  };
  modal.onclose = () => {
    if (!modal.open) {
      modal.replaceChildren();
      modal.onkeydown = null;
      if (!controller.signal.aborted) options.select?.();
    }
  };
  body.append(toolbar, results, modal);
  let books = [],
    matches = [],
    owner = false,
    listMode = false,
    pending = false,
    etag;
  const close = () => modal.close();

  async function request(suffix = '', method = 'GET', data) {
    const headers = {};
    if (data) headers['Content-Type'] = 'application/json';
    if (method !== 'GET' && suffix !== '/session') headers['If-Match'] = etag;
    const response = await fetch('/api/books' + suffix, {
      method,
      headers,
      cache: 'no-store',
      signal: controller.signal,
      body: JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    books = result.books;
    owner = result.owner;
    // Intermediaries can mark a compressed response's ETag as weak.
    etag = response.headers.get('ETag')?.replace(/^W\//, '');
  }
  function view(showList) {
    listMode = showList;
    render();
  }
  function render() {
    filters.hidden = !books.length;
    add.hidden = !owner;
    manage.hidden = false;
    manage.replaceChildren(...(owner ? ['Sign out'] : [icon('lock'), 'Manage']));
    manage.onclick = owner ? logout : () => login();
    shelf.setAttribute('aria-pressed', String(!listMode));
    list.setAttribute('aria-pressed', String(listMode));
    const query = searchable(search.value.trim());
    matches = query
      ? books.filter((book) =>
          searchable([book.title, book.author, book.year, book.note].join(' ')).includes(query),
        )
      : books;
    count.textContent = matches.length + (matches.length === 1 ? ' book' : ' books');
    results.replaceChildren();
    if (!matches.length) {
      results.append(node('p', 'message', query ? 'No books match that search.' : 'The shelf is empty.'));
      if (query)
        results.append(
          button('Clear search', () => {
            search.value = '';
            render();
            search.focus();
          }),
        );
      return;
    }
    let plank;
    matches.forEach((book, i) => {
      const item = button('', () => detail(i), listMode ? 'item' : 'book');
      item.setAttribute('aria-label', label(book));
      item.setAttribute('aria-haspopup', 'dialog');
      item.title = label(book);
      if (listMode) {
        const info = node('span', 'info', book.title);
        info.append(node('small', '', book.author));
        item.append(cover(book), info, node('span', 'year', book.year), icon('right'));
        results.append(item);
      } else {
        if (i % 3 === 0) {
          plank = node('div', 'plank');
          results.append(plank);
        }
        item.append(cover(book));
        plank.append(item);
      }
    });
  }
  async function load() {
    count.textContent = 'Loading…';
    results.replaceChildren();
    try {
      await request();
      render();
      if (options.bookId) {
        const index = books.findIndex((b) => b.id === options.bookId);
        if (index !== -1) detail(index);
        else results.prepend(node('p', 'message', 'That book is no longer on the shelf.'));
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      count.textContent = '';
      results.replaceChildren(node('p', 'message', 'Couldn’t load the shelf.'), button('Try again', load));
    }
  }

  function show(heading, focused, mode, ...content) {
    heading.id = 'bk-title';
    const x = button('Close', close, 'icon-button', 'close');
    x.classList.add('bk-close');
    modal.dataset.mode = mode;
    modal.replaceChildren(x, ...content);
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    (focused || x).focus({ preventScroll: true });
  }
  function detail(i) {
    const book = matches[i];
    const heading = node('h3', 'title', book.title);
    const text = node('div', 'description');
    const more = node('div', 'actions');
    const copy = button(
      'Copy link',
      async () => {
        const url = new URL('/books/' + encodeURIComponent(book.id), location.origin).href;
        try {
          await navigator.clipboard.writeText(url);
          copy.textContent = 'Copied';
        } catch {
          const field = node('input', 'field');
          field.value = url;
          field.readOnly = true;
          field.setAttribute('aria-label', 'Book link');
          copy.replaceWith(field);
          field.select();
        }
      },
      'action',
      'link',
    );
    more.append(copy);
    if (owner) more.append(button('Edit book', () => edit(book), 'primary'));
    text.append(heading, node('p', 'author', book.author));
    if (book.year) text.append(node('p', 'read', 'Read in ' + book.year));
    const original = Object.hasOwn(jackets, book.id) ? jackets[book.id] : null;
    const summary = book.note || (original?.title === book.title ? original.description : '');
    if (summary) text.append(node('p', 'note', summary));
    text.append(more);
    const controls = node('div', 'step');
    const jacket = cover(book);
    modal.onkeydown = null;
    if (matches.length > 1) {
      const navigate = (dx) => detail((i + dx + matches.length) % matches.length);
      controls.append(
        button('Previous book', () => navigate(-1), 'icon-button', 'left'),
        node('span', 'count', i + 1 + ' / ' + matches.length),
        button('Next book', () => navigate(1), 'icon-button', 'right'),
      );
      modal.onkeydown = (e) => {
        if (e.target.matches('input')) return;
        if (e.key === 'ArrowRight') navigate(1);
        if (e.key === 'ArrowLeft') navigate(-1);
      };
      let startX;
      jacket.onpointerdown = (e) => {
        startX = e.clientX;
        jacket.setPointerCapture(e.pointerId);
      };
      jacket.onpointerup = (e) => {
        if (Math.abs(e.clientX - startX) > 30) navigate(e.clientX < startX ? 1 : -1);
      };
    }
    const artwork = node('div', 'jacket');
    artwork.append(jacket, controls);
    show(heading, null, 'cover', artwork, text);
    options.select?.(book.id);
  }

  function form(title, submitText, fields, save) {
    const heading = node('h3', 'title', title);
    const form = node('form', 'form');
    const warning = node('p', 'error');
    warning.setAttribute('role', 'alert');
    const actions = node('div', 'actions');
    const submit = button(submitText, null, 'primary');
    submit.type = 'submit';
    actions.append(button('Cancel', close), submit);
    form.append(heading, ...fields, warning, actions);
    modal.onkeydown = null;
    show(heading, form.querySelector('input'), 'form', form);
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (pending) return;
      pending = true;
      const controls = [...modal.querySelectorAll('button,input,textarea')];
      controls.forEach((b) => (b.disabled = true));
      submit.textContent = 'Please wait…';
      warning.textContent = '';
      try {
        await save();
      } catch (error) {
        if (!controller.signal.aborted)
          warning.textContent =
            problems[error.message] || 'Couldn’t save changes. Check your connection and try again.';
      } finally {
        pending = false;
        controls.forEach((b) => (b.disabled = false));
        submit.textContent = submitText;
      }
    };
    return { actions, warning };
  }
  function field(text, limit, value = '', type = 'text') {
    const label = node('label', 'label', text);
    const input = node(type === 'textarea' ? 'textarea' : 'input', 'field');
    if (type !== 'textarea') input.type = type;
    input.maxLength = limit;
    input.value = value;
    label.append(input);
    return label;
  }

  function login(resume) {
    const key = field('Bookshelf key', 128, '', 'password');
    const input = key.lastChild;
    input.autocomplete = 'current-password';
    input.autocapitalize = 'none';
    input.spellcheck = false;
    input.required = true;
    const copy = resume
      ? 'Your session expired. Sign in to continue.'
      : 'Enter your private key to update the public shelf.';
    form('Manage bookshelf', 'Sign in', [node('p', 'message', copy), key], async () => {
      await request('/session', 'POST', { key: input.value.trim() });
      input.value = '';
      render();
      if (resume) resume();
      else close();
    });
  }
  function logout() {
    form(
      'Sign out?',
      'Sign out',
      [node('p', 'message', 'You’ll need the bookshelf key to make more changes.')],
      async () => {
        await request('/session', 'DELETE');
        render();
        close();
      },
    );
  }
  function edit(book, draft = book, warning = '') {
    const title = field('Title', 180, draft?.title);
    title.lastChild.required = true;
    const author = field('Author', 120, draft?.author);
    const year = field('Year read', 4, draft?.year);
    const date = year.lastChild;
    date.pattern = '[0-9]{4}';
    date.inputMode = 'numeric';
    const row = node('div', 'fields');
    row.append(author, year);
    const note = field('Reading notes', 1800, draft?.note, 'textarea');
    note.lastChild.rows = 4;
    const hint = node('p', 'message', 'Books and notes are public. Only the title is required.');
    const ui = form(
      book ? 'Edit book' : 'Add a book',
      book ? 'Save changes' : 'Add book',
      [hint, title, row, note],
      async () => {
        const [name, by, when, memo] = [title, author, year, note].map((el) => el.lastChild.value.trim());
        const input = { title: name, author: by, year: when, note: memo };
        try {
          await request(book ? '/' + book.id : '', book ? 'PUT' : 'POST', input);
          search.value = '';
          render();
          close();
        } catch (error) {
          if (error.message === 'unauthorized')
            return login(() => edit(book, input, 'Review your draft before saving.'));
          if (!['conflict', 'not_found'].includes(error.message)) throw error;
          await request();
          render();
          const latest = book && books.find((entry) => entry.id === book.id);
          const warn =
            book && !latest
              ? 'This book was removed. You can add it again.'
              : 'The shelf changed. Review your draft and save again to apply these changes.';
          edit(latest, input, warn);
        }
      },
    );
    ui.warning.textContent = warning;
    if (book) ui.actions.prepend(button('Remove', () => remove(book), 'danger'));
  }
  function remove(book) {
    const ui = form(
      'Remove book?',
      'Remove book',
      [node('p', 'message', '“' + book.title + '” and any notes will disappear from the shelf.')],
      async () => {
        try {
          await request('/' + book.id, 'DELETE');
          search.value = '';
          render();
          close();
        } catch (error) {
          if (error.message === 'unauthorized') return login();
          if (!['conflict', 'not_found'].includes(error.message)) throw error;
          await request();
          render();
          ui.actions.replaceChildren(button('Back to shelf', close));
          ui.warning.textContent = 'The shelf changed. Check the latest details before trying again.';
        }
      },
    );
    ui.actions.lastChild.classList.add('bk-remove');
  }
  load();
  return () => {
    controller.abort();
    close();
    reader.classList.remove('sd-books');
    manage.remove();
    quote.remove();
    toolbar.remove();
    results.remove();
    modal.remove();
  };
}
