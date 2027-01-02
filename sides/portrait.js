import { paths } from './routes.js';

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};

function still(photo, loading = 'eager') {
  const { src, alt, width, height } = photo;
  const image = el('img');
  Object.assign(image, { alt, width, height, loading, decoding: 'async', src });
  return image;
}

// Show the print for the current chapter, without loading every full-sized
// original when someone is just scanning the list.
function mountPrint(heading) {
  const print = el('figure', 'sd-print');
  print.setAttribute('aria-hidden', 'true');
  heading.append(print);
  let current;
  return (photo) => {
    if (!photo || current === photo) return;
    current = photo;
    const image = still(photo);
    image.onerror = () => {
      if (current === photo) print.replaceChildren();
    };
    image.onload = () => {
      if (current !== photo) return;
      print.replaceChildren(image);
      if (photo.caption) print.append(el('figcaption', '', photo.caption));
    };
  };
}

export function mountPortrait(body, tools, { intro, stories, photos, row, articleBody }) {
  const reader = body.closest('.sd-reader');
  reader.classList.add('sd-portrait');
  const copy = articleBody(intro);
  const album = el('nav', 'sd-album');
  album.id = 'photo-album';
  album.tabIndex = -1;
  album.setAttribute('aria-label', 'Photo album');
  const title = el('h3', '', 'Photo album');
  title.append(el('small', 'sd-no', stories.length === 1 ? '1 story' : stories.length + ' stories'));
  album.append(title);
  body.append(copy, album);

  // The old intro points at a separate page. The album now lives right here.
  for (const link of copy.querySelectorAll('a[href="/outside-work"], a[href="/outside-work/"]')) {
    delete link.dataset.go;
    link.href = '#photo-album';
    link.onclick = (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      album.focus({ preventScroll: true });
      album.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    };
  }

  const preview = mountPrint(tools.parentElement);
  preview(photos.away || photos[stories[0]?.id]);
  let pending;
  stories.forEach(({ id, title }, i) => {
    const link = row(album, String(i + 1).padStart(2, '0'), title, id);
    const photo = photos[id];
    if (!photo) return;
    const thumb = el('img', 'sd-thumb');
    Object.assign(thumb, { alt: '', loading: 'lazy', src: photo.thumb || photo.src });
    thumb.onerror = () => thumb.remove();
    link.firstChild.after(thumb);
    link.onpointerenter = (event) => {
      if (event.pointerType === 'mouse') pending = setTimeout(() => preview(photo), 120);
    };
    link.onpointerleave = () => clearTimeout(pending);
    link.onfocus = () => {
      clearTimeout(pending);
      preview(photo);
    };
  });
  return () => {
    clearTimeout(pending);
    reader.classList.remove('sd-portrait');
  };
}

// Keep complete sentences where possible. Extract text only so a source
// paragraph containing a link never creates a nested anchor in this preview.
function excerpt(copy) {
  const first = copy.querySelector('p')?.textContent.trim();
  if (!first || first.length <= 175) return first;
  return first.match(/^.{1,175}[.!?](?=\s)/)?.[0] || first.slice(0, 175).replace(/\s+\S*$/, '') + '…';
}

export function mountJournal(body, tools, { stories, photos, articleBody }) {
  const reader = body.closest('.sd-reader');
  reader.classList.add('sd-journal');
  stories.forEach(({ id, title, html }) => {
    const link = el('a', 'sd-post');
    link.dataset.go = id;
    link.href = paths.journal + '/' + id;
    link.setAttribute('aria-label', 'Read entry “' + title + '”');
    const text = el('div');
    const photo = photos[id];
    if (photo) {
      const figure = el('figure');
      const image = still(photo, 'lazy');
      image.onerror = () => {
        figure.remove();
        if (photo.caption) text.prepend(el('p', 'sd-no', photo.caption));
      };
      figure.append(image);
      if (photo.caption) figure.append(el('figcaption', '', photo.caption));
      link.append(figure);
    }
    text.append(el('h3', '', title));
    const first = excerpt(articleBody(html));
    if (first) text.append(el('p', 'sd-prose', first));
    const more = el('span', 'sd-link', 'Read entry');
    const arrow = tools.querySelector('.sd-back svg')?.cloneNode(true);
    if (arrow) more.append(arrow);
    text.append(more);
    link.append(text);
    body.append(link);
  });
  return () => reader.classList.remove('sd-journal');
}
