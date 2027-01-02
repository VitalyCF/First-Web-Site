// The same route names are used by the Worker and by the browser history.
export const host = 'sides.kirshchenya.com';
export const paths = {
  home: '/',
  cv: '/cv',
  work: '/work-notes',
  projects: '/projects',
  awards: '/awards',
  life: '/outside-work',
  personal: '/side-projects',
  'fly-cut': '/fly',
  index: '/search',
  about: '/about',
  vinyl: '/vinyl/',
};
const atPath = new Map(Object.entries(paths).map(([id, path]) => [path, id]));
const legacy = new Map(
  Object.entries({ story: 'cv', thinking: 'work', work: 'work', projects: 'projects', outside: 'life' }),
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
  if (slug && !['work', 'life', 'projects', 'personal', 'cv', 'awards'].includes(group)) return null;
  return {
    page: group,
    item: slug || url.hash.slice(1),
    side: group === 'index' && url.searchParams.get('side') === 'B' ? 'B' : undefined,
  };
}
