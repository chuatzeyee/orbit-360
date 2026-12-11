// Fails a build that still holds anything of the demonstration: the word, an
// invented person or organisation, or a route of the in-browser backend.
// The names are read from the engine's sample, so a new one is caught too.
// Usage: node tools/pages/check-shipped.mjs [output folder]
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const out = resolve(process.argv[2] ?? join(root, 'dist/apps/web/browser'));
const TEXT = new Set(['.js', '.mjs', '.html', '.css', '.json', '.txt', '.svg', '.map', '.webmanifest']);

if (!existsSync(join(out, 'index.html'))) {
  console.error(`No index.html in ${out}. Build the web application first.`);
  process.exit(1);
}

/** The invented people, their sign-in names and the domain of their addresses. */
function sampleNames() {
  const text = readFileSync(join(root, 'libs/engine/src/sample/organisation.ts'), 'utf8');
  const people = [...text.matchAll(/person\(\s*\d+,\s*'([^']+)',\s*'([^']+)'/g)];
  if (people.length < 10) {
    console.error('The sample people could not be read: the check would pass anything.');
    process.exit(1);
  }
  const domain = /SAMPLE_EMAIL_DOMAIN = '([^']+)'/.exec(text)?.[1];
  const company = /SEED_COMPANY_NAME = '([^']+)'/.exec(
    readFileSync(join(root, 'apps/web/src/app/core/backend/demo/seed/site-settings.ts'), 'utf8'),
  )?.[1];
  if (!domain || !company) {
    console.error('The sample domain or the seed organisation could not be read.');
    process.exit(1);
  }
  return [...people.flatMap(([, username, displayName]) => [username, displayName]), domain, company];
}

/**
 * The people of the engine's report examples. The examples themselves ship
 * (a report design is previewed on them), so the pages show those people by
 * what they are to the reviewee and their names must not reach a build.
 */
function exampleNames() {
  const text = readFileSync(
    join(root, 'libs/engine/src/modules/reporting/report/examples/example-cycles.ts'),
    'utf8',
  );
  const block = /DISPLAY_NAMES[^=]*=\s*\{([^}]*)\}/.exec(text)?.[1] ?? '';
  const names = [...block.matchAll(/'([^']+)'/g)].map(([, name]) => name);
  if (names.length < 10) {
    console.error('The people of the report examples could not be read: the check would pass anything.');
    process.exit(1);
  }
  return names;
}

const literal = (words) => new RegExp(words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const FORBIDDEN = [
  ['the word', /demonstration/i],
  ['the word', /\binvented\b/i],
  ['a route of the in-browser backend', /\/demo\//],
  ...sampleNames().map((name) => ['an invented name', literal(name)]),
  ...exampleNames().map((name) => ['an invented name of the report examples', literal(name)]),
];

function* files(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (TEXT.has(extname(entry.name))) yield path;
  }
}

const findings = [];
let read = 0;
for (const path of files(out)) {
  read += 1;
  const text = readFileSync(path, 'utf8');
  for (const [what, pattern] of FORBIDDEN) {
    const found = pattern.exec(text);
    if (found) {
      const around = text.slice(Math.max(0, found.index - 40), found.index + found[0].length + 40).replace(/\s+/g, ' ');
      findings.push(`${relative(out, path)}: ${what} "${found[0]}" in "...${around}..."`);
    }
  }
}

if (findings.length > 0) {
  console.error(`check-shipped: ${findings.length} finding(s) in ${out}`);
  findings.forEach((finding) => console.error(`  ${finding}`));
  process.exit(1);
}
console.log(`check-shipped: 0 findings in ${read} files of ${out} (${FORBIDDEN.length} patterns).`);
