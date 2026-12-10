// Applies the chosen look before the first paint, beside theme-init.js (a file of
// the product, never an inline script). Three looks are being compared side by side:
// "luminous", the default, "instrument" and "instrument-luminous". Only a stored look
// other than the default marks the page; nothing stored, storage refused or any other
// value leaves the default.
(function () {
  let stored = null;
  try {
    stored = localStorage.getItem('orbit360.look');
  } catch {
    // Storage is refused: the default look.
  }
  if (stored === 'instrument' || stored === 'instrument-luminous') {
    document.documentElement.setAttribute('data-look', stored);
  }
})();
