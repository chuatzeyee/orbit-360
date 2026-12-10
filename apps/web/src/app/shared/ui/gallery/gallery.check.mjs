// The browser check of the component gallery.
//
// It drives the installed Chrome against a running development server and asserts, in
// the light theme and in the dark theme, what the unit runner's document cannot show:
// layout, colour, target sizes, the platform's own keyboard, pointer and touch behaviour,
// and focus rings. It writes captures to the folder given and exits 1 with a list of
// what it found.
//
// Usage, from the repository root:
//   node apps/web/src/app/shared/ui/gallery/gallery.check.mjs http://localhost:4200 tmp/gallery/gallery
//
// Run it while nobody is saving files: when the development server reloads the page in
// mid-walk, the walk is cut short and that shows as a finding.
//
// It has no dependency beyond the Playwright library the workspace already holds. Its
// parts are beside it: gallery.check.kit.mjs (what they share), gallery.check.page.mjs
// (what is measured on the whole page) and gallery.check.parts.mjs (each component,
// driven). Increment E moves them to apps/web/checks/.
import { WIDTHS, browser, captures, out, problems, run, tally } from './gallery.check.kit.mjs';
import { besideToasts, measured, motion, walked } from './gallery.check.page.mjs';
import { byTouch, driven } from './gallery.check.parts.mjs';

for (const theme of ['light', 'dark']) {
  for (const part of [measured, walked, driven, byTouch, besideToasts, motion]) await run(part, theme);
}
await browser.close();

console.log(
  `Gallery checked in both themes at ${WIDTHS.join(', ')}: ${tally.targets} targets, ` +
    `${tally.texts} pieces of text, ${tally.stops} stops by Tab and ${tally.stopsBesideToasts} more with toasts standing.`,
);
console.log(`${captures.length} captures in ${out}, among them the controls the direction does not draw:`);
for (const path of captures.filter((p) => !/gallery-(light|dark)-\d+/.test(p))) console.log(`  ${path}`);
console.log(problems.length ? `PROBLEMS (${problems.length}):\n  ${[...new Set(problems)].join('\n  ')}` : 'No problems found.');
process.exit(problems.length ? 1 : 0);
