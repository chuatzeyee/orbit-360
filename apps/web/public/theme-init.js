// Sets the theme before the first paint. A file of the product, never an inline script. The rule is the one ThemeService applies: light unless dark is stored; a stored
// "device" follows the device's setting. Nothing stored, storage refused or any other
// value gives light.
(function () {
  let stored = null;
  try {
    stored = localStorage.getItem('orbit360.theme');
  } catch {
    // Storage is refused: light.
  }
  let theme = stored === 'dark' ? 'dark' : 'light';
  if (stored === 'device') {
    theme = matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
  try {
    // There was once a choice of looks, kept under this key. Nothing reads it now.
    localStorage.removeItem('orbit360.look');
  } catch {
    // Storage is refused: there is nothing to remove.
  }
})();
