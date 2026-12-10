// The shell's browser check.
//
//   node apps/web/src/app/core/layout/shell.check.mjs http://localhost:4200 <output folder>
//
// It drives the installed Chrome against a running development server, in the light and
// in the dark theme, and checks what the unit runner's document cannot show: the theme
// before the first paint, layout at each width, real focus, the requests a page makes.
// It exits 0 when nothing is found, and otherwise lists what it found. Captures are
// written to the output folder.
//
// Run it while nobody is saving files: when the development server reloads the page in
// mid-walk, the walk is cut short and that shows as a finding. A production build served
// on one origin has no such reloads.
//
// To see the shell as a member of staff and as an administrator without an API, the check
// answers the session's own three requests itself, in the contract's shapes: the public
// configuration, who is signed in, and signing out. That is acceptable for a check of a
// component; it is not carried into the end-to-end suite.
//
// It has no dependency beyond the Playwright library the workspace already holds. Its
// parts are beside it: shell.check.kit.mjs (what they share), shell.check.foundation.mjs
// (theme, typefaces, base styles, page pattern, compatibility layer) and
// shell.check.shell.mjs (bar, panel, skip link, theme control, routes).
// Increment E moves them to apps/web/checks/.
import {
  checkBase,
  checkCompatibilityLayer,
  checkFonts,
  checkPagePattern,
  checkThemeBeforeFirstPaint,
} from './shell.check.foundation.mjs';
import { THEMES, browser, failures, notes, out } from './shell.check.kit.mjs';
import {
  checkMenu,
  checkRoutes,
  checkSkipLinkAndFocus,
  checkThemeControl,
  checkWidths,
  wordsInsteadOfIcons,
} from './shell.check.shell.mjs';

checkCompatibilityLayer();
await checkThemeBeforeFirstPaint();
for (const theme of THEMES) {
  await checkFonts(theme);
  await checkBase(theme);
  await checkPagePattern(theme);
  await checkWidths(theme);
  await checkSkipLinkAndFocus(theme);
  await checkMenu(theme);
  await checkThemeControl(theme);
  await checkRoutes(theme);
}
await browser.close();

if (wordsInsteadOfIcons.size > 0) {
  // Not a finding of the shell: these names are not in the first build's icon font at
  // all, so the first build drew them as words too. They go when their screens are moved.
  notes.push(
    `icons the first build's own font does not hold, read as words: ${[...wordsInsteadOfIcons].join(', ')}`,
  );
}
notes.forEach((note) => console.log(`note: ${note}`));
if (failures.length > 0) {
  console.error(
    `shell check: ${failures.length} found\n` +
      failures.map((failure) => `  - ${failure}`).join('\n'),
  );
  process.exit(1);
}
console.log(
  `shell check: nothing found in ${THEMES.join(' and ')}; captures in ${out}`,
);
