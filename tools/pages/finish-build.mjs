// Finishes a build for a static host that has no rewrite rules.
//   404.html      a copy of index.html, so that a deep link opens the application
//   version.json  what was built and when, for the page that asks whether it is stale
// Usage: node tools/pages/finish-build.mjs [output folder]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const out = resolve(process.argv[2] ?? join(root, 'dist/apps/web/browser'));
const index = join(out, 'index.html');

if (!existsSync(index)) {
  console.error(`No index.html in ${out}. Build the web application first.`);
  process.exit(1);
}

function commit() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const html = readFileSync(index, 'utf8');
const base = /<base href="([^"]*)"/.exec(html)?.[1] ?? null;

copyFileSync(index, join(out, '404.html'));
writeFileSync(
  join(out, 'version.json'),
  JSON.stringify({ version, commit: commit(), builtAt: new Date().toISOString(), base }, null, 2) + '\n',
);
console.log(`Finished ${out}: 404.html and version.json written (base ${base}).`);
