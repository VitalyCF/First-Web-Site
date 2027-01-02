const folder = '/sides-media/art/icons/';

// Some browsers probe these paths even when the document specifies an icon.
// Resolve them on the main host only, as the archive has its own favicon.
export const iconAliases = new Map([
  ['/favicon.ico', folder + 'vk.ico'],
  ['/favicon.svg', folder + 'vk.svg'],
  ['/apple-touch-icon.png', folder + 'vk-180.png'],
  ['/apple-touch-icon-precomposed.png', folder + 'vk-180.png'],
  ['/site.webmanifest', folder + 'site.webmanifest'],
]);

export const iconHead = `<link rel="icon" type="image/png" sizes="32x32" href="${folder}vk-32.png">
<link rel="icon" type="image/png" sizes="192x192" href="${folder}vk-192.png">
<link rel="icon" type="image/svg+xml" sizes="any" href="${folder}vk.svg">
<link rel="apple-touch-icon" sizes="180x180" href="${folder}vk-180.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="apple-mobile-web-app-title" content="Kirshchenya">
<meta name="application-name" content="Vitaly Kirshchenya">`;
