// The public assets below may evolve independently in the current portfolio.
// On classic, serve the same bytes across releases, including the 121-record catalogue.
export const classicFiles = new Map(
  [
    '/styles.css',
    '/script.js',
    '/carousel.js',
    '/vinyl/room.css',
    '/vinyl/collection.js',
    '/vinyl/file-match.js',
    '/vinyl/spotify.js',
    '/vinyl/guest.js',
    '/vinyl/music.js',
  ].map((path) => [path, 'classic' + path.replaceAll('/', '-')]),
);
