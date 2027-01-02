// The same route names are used by the Worker and by the browser history.
export const host = 'kirshchenya.com';
export const previewHost = 'sides.kirshchenya.com';
export const classicHost = 'classic.kirshchenya.com';
export const paths = {
  home: '/',
  cv: '/cv',
  work: '/work-notes',
  projects: '/projects',
  awards: '/awards',
  life: '/outside-work',
  journal: '/journal',
  books: '/books',
  'fly-cut': '/fly',
  index: '/search',
  horizon: '/horizon',
  vinyl: '/vinyl/',
};
const atPath = new Map(Object.entries(paths).map(([id, path]) => [path, id]));
atPath.set('/about', 'life');
atPath.set('/side-projects', 'projects');
const legacy = new Map(
  Object.entries({
    story: 'cv',
    thinking: 'work',
    work: 'work',
    projects: 'projects',
    outside: 'life',
    about: 'life',
  }),
);

export function route(url) {
  const clean =
    url.pathname
      .replace(/\.html$/, '')
      .replace(/^\/index$/, '/')
      .replace(/\/$/, '') || '/';
  if (clean === '/life') return { page: 'home', side: 'B' };
  if (clean === '/work') return { page: 'home', side: 'A' };
  if (clean === '/') {
    const page = legacy.get(url.hash.slice(1)) || 'home';
    return { page, side: page === 'life' ? 'B' : 'A' };
  }
  const [, section, slug, extra] = clean.split('/');
  const group = atPath.get('/' + section);
  if (!group || extra !== undefined) return null;
  if (group === 'books' && slug && !/^[a-z0-9-]{1,64}$/.test(slug)) return null;
  if (slug && !['work', 'life', 'journal', 'projects', 'books', 'cv', 'awards'].includes(group)) return null;
  const item = slug || url.hash.slice(1);
  if (group === 'projects' && item === 'physics') return { page: 'horizon', side: 'B' };
  return {
    page: group,
    item,
    side: group === 'index' && url.searchParams.get('side') === 'B' ? 'B' : undefined,
  };
}
