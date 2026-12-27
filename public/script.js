const root = document.documentElement;

function applyTheme(theme) {
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#191b20' : '#f7f6f2';
  document.querySelector('#theme')?.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
}

function restoreTheme() {
  try {
    applyTheme(localStorage.getItem('vitaly-site-theme') === 'dark' ? 'dark' : 'light');
  } catch {
    applyTheme('light');
  }
}

// Match the previous page before the first paint, including on history navigation.
restoreTheme();
window.addEventListener('pageshow', event => {
  if (event.persisted) restoreTheme();
});

document.addEventListener('DOMContentLoaded', () => {
  const themeButton = document.querySelector('#theme');
  const menuButton = document.querySelector('#menu');
  const navigation = document.querySelector('#nav');

  applyTheme(root.dataset.theme);
  themeButton.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
    try { localStorage.setItem('vitaly-site-theme', theme); } catch { /* Storage is optional. */ }
  });

  function toggleMenu(open) {
    navigation.classList.toggle('open', open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.textContent = open ? 'Close' : 'Menu';
  }

  menuButton.addEventListener('click', event => {
    const open = !navigation.classList.contains('open');
    toggleMenu(open);
    if (open && event.detail === 0) navigation.querySelector('a').focus();
  });
  function closeOutsideMenu(event) {
    if (navigation.classList.contains('open') && !event.target.closest('.mast')) toggleMenu(false);
  }

  document.addEventListener('focusin', closeOutsideMenu);
  document.addEventListener('click', closeOutsideMenu);
  navigation.addEventListener('click', () => toggleMenu(false));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && navigation.classList.contains('open')) {
      event.preventDefault();
      toggleMenu(false);
      menuButton.focus();
    }
  }, { capture: true });
  window.matchMedia('(max-width: 900px)').addEventListener('change', () => toggleMenu(false));
});
