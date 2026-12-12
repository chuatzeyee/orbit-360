#!/usr/bin/env node
// The public-safety check. Everything in this repository and in its build is
// published, so this check fails when it finds something that must not be:
//
//   1. the address or identifier of a hosting account;
//   2. an e-mail address that is not on a reserved example domain, or the one
//      published contact named below;
//   3. a font that is not on the allow-list below;
//   4. a picture or other media file that is not on the allow-list below;
//   5. any pattern of a list of your own, when PRIVATE_NAMES points at one.
//
// Usage:
//   node tools/checks/public-safety.mjs [source folder] [build folder]
//   PRIVATE_NAMES=/path/to/names.txt node tools/checks/public-safety.mjs . dist/apps/web/browser
//
// The list holds one regular expression per line, matched without regard to case;
// blank lines and lines beginning with # are skipped. It is for names a project
// chooses not to publish, so it is kept outside the repository. A pattern is tried
// on each line and, so that a line break cannot hide a name, on the text with its
// lines joined.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);

/** Folders never read: other people's code, caches and (for the source) the build. */
const SKIPPED_FOLDERS = new Set([
  '.git',
  'node_modules',
  '.nx',
  '.angular',
  'coverage',
  'tmp',
  'test-results',
  'playwright-report',
]);

/** 1. Hosting accounts. Each is [what it is, pattern]. */
const INFRASTRUCTURE = [
  ['a container registry host', /\b[\w.-]+\.azurecr\.io\b|\bghcr\.io\/|\bdocker\.io\/|\b[\w.-]+\.dkr\.ecr\.[\w.-]+|\b[\w.-]+-docker\.pkg\.dev\b/i],
  ['a cloud host name', /\b[\w.-]+\.(?:windows\.net|azurewebsites\.net|azurecontainerapps\.io|onmicrosoft\.com|amazonaws\.com|appspot\.com|run\.app|cloudfunctions\.net)\b/i],
  ['an identity tenant address', /login\.microsoftonline\.com|sts\.windows\.net|\b[\w-]+\.auth\.[\w-]+\.amazoncognito\.com/i],
  ['a subscription path', /\/subscriptions\/[0-9a-f-]{8,}/i],
  ['a tenant-like identifier', /\b(?:tenant|subscription|client|directory|object)[ _-]?id\b[^\n]{0,24}\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i],
  ['a build-cloud identifier', /nxCloud(?:Id|AccessToken)/],
  // Keys of the coach's model providers: Groq's, and a Cloudflare token where one is sent.
  ['a model provider key', /\bgsk_[A-Za-z0-9]{20,}|\bBearer\s+[A-Za-z0-9_-]{40}(?![A-Za-z0-9_-])/],
];

/** 2. E-mail addresses may only be on names reserved for examples (RFC 2606, RFC 6761). */
const EMAIL = /[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})/g;
const RESERVED_DOMAIN = /(?:^|\.)(?:example\.(?:com|org|net)|example|test|invalid|localhost)$/i;
/**
 * The one real address that is published on purpose: the Data Protection Officer of
 * the service, which the privacy page and the documents name. Exactly this address.
 */
const PUBLISHED_ADDRESSES = new Set(['chuatzeyee@outlook.com']);
/** Text that has the shape of an address and is not one: package names with versions. */
const NOT_AN_ADDRESS = /^(?:\d[\w.-]*|[\w.-]*\d+\.\d+[\w.-]*)$/;

/** 3. Fonts: the families that may be named, and the files that may be shipped. */
const FONT_FAMILIES = new Set(
  [
    'Fraunces',
    'Google Sans',
    'Google Sans Variable',
    'IBM Plex Sans',
    // A licensed display face. Its NAME may be written anywhere; its files are never
    // in the repository (see FONT_FILE_IN_A_BUILD below).
    'Canela',
    // Not a face of its own: the name a build that carries Canela gives IBM Plex Sans
    // fitted to Canela's widths, drawn until Canela's files arrive
    // (tools/pages/finish-build.mjs). Its files are the IBM Plex Sans ones above.
    'Orbit Serif Stand-in',
    'Material Icons Outlined',
    // Faces of the device, named as fallbacks and never shipped.
    'Segoe UI',
    'Helvetica Neue',
    'Arial',
    'Roboto',
    'Georgia',
    'Times New Roman',
    'Menlo',
    'Consolas',
    'Courier New',
    'SFMono-Regular',
  ].map((name) => name.toLowerCase()),
);
const GENERIC_FAMILY =
  /^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|emoji|math|inherit|initial|unset|revert|-apple-system|BlinkMacSystemFont)$/i;
const FONT_FILE = /\.(?:woff2?|ttf|otf|eot)$/i;
const FONT_FILE_ALLOWED =
  /^(?:fraunces|google-sans|ibm-plex-sans|material-?icons-?outlined)[\w.-]*\.(?:woff2?)$/i;
// The four licensed cuts the build step copies in from outside the repository
// (tools/pages/finish-build.mjs, ORBIT_FONTS_DIR). Allowed in a build only: in the
// source the same file is "a font file that is not on the allow-list".
const FONT_FILE_IN_A_BUILD = /^canela-(?:thin|regular|medium|bold)\.woff2$/;
const FONT_DECLARATION =
  /(?:font-family|--font-[\w-]+)\s*:\s*([^;{}]+)|\bfont\s*:\s*[^;{}]*?\d(?:px|rem|em|%)(?:\s*\/\s*[\d.]+(?:px|rem|em|%)?)?\s+([^;{}]+)|local\(\s*(['"][^'"]+['"])\s*\)/gi;

/** 4. Pictures and other media: only these, by path from the folder scanned. */
const MEDIA_FILE = /\.(?:png|jpe?g|gif|webp|avif|bmp|ico|svg|tiff?|heic|mp4|webm|mov|pdf|psd|ai)$/i;
const MEDIA_ALLOWED = new Set(['apps/web/public/favicon.svg', 'favicon.svg']);

const TEXT_FILE =
  /\.(?:ts|cts|mts|js|cjs|mjs|json|jsonc|html?|s?css|md|txt|svg|ya?ml|toml|xml|map|webmanifest|sh|editorconfig|npmrc|gitignore|prettierrc|prettierignore)$|^(?:LICEN[CS]E|NOTICE|README)[\w.-]*$|^\.[\w.-]+$/i;

function listedPatterns() {
  const path = process.env.PRIVATE_NAMES;
  if (!path) return [];
  if (!existsSync(path)) {
    console.error(`public-safety: PRIVATE_NAMES points at ${path}, which does not exist.`);
    process.exit(2);
  }
  return readFileSync(path, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line, index) => {
      try {
        return [`listed pattern ${index + 1}`, new RegExp(line, 'i')];
      } catch {
        console.error(`public-safety: listed pattern ${index + 1} is not a regular expression.`);
        process.exit(2);
      }
    });
}

function filesUnder(root, skipBuild) {
  const found = [];
  const walk = (folder) => {
    for (const name of readdirSync(folder)) {
      if (SKIPPED_FOLDERS.has(name)) continue;
      if (skipBuild && folder === root && name === 'dist') continue;
      const path = join(folder, name);
      const stats = statSync(path);
      if (stats.isDirectory()) walk(path);
      else if (stats.isFile()) found.push(path);
    }
  };
  walk(root);
  return found;
}

/** The families a declaration names, without quotes; values that are not names are left out. */
function familiesOf(value) {
  return value
    .replace(/!important/gi, '')
    .split(',')
    .map((part) => part.trim().replace(/^['"]|['"]$/g, '').trim())
    .filter(
      (name) =>
        name &&
        !/^var\(|^#\{|^\$|[(){}$]/.test(name) &&
        !GENERIC_FAMILY.test(name) &&
        /^[A-Za-z][\w -]*$/.test(name),
    );
}

function scan(root, { isBuild, patterns }) {
  const findings = [];
  const report = (path, line, what, text) =>
    findings.push({ path: relative(root, path).split(sep).join('/'), line, what, text });

  for (const path of filesUnder(root, !isBuild)) {
    if (resolve(path) === SELF) continue;
    const name = path.split(sep).pop();
    const shown = relative(root, path).split(sep).join('/');

    for (const [what, pattern] of patterns) {
      if (pattern.test(shown)) report(path, 0, `${what} in a file name`, shown);
    }
    if (
      FONT_FILE.test(name) &&
      !FONT_FILE_ALLOWED.test(name) &&
      !(isBuild && FONT_FILE_IN_A_BUILD.test(name))
    ) {
      report(path, 0, 'a font file that is not on the allow-list', name);
    }
    if (MEDIA_FILE.test(name) && !MEDIA_ALLOWED.has(shown)) {
      report(path, 0, 'a picture or media file that is not on the allow-list', name);
    }
    if (!TEXT_FILE.test(name)) continue;

    const text = readFileSync(path, 'utf8');
    const isStyle = /\.(?:s?css|html?|js|mjs|ts)$/i.test(name);
    // A licence text and the lock file quote other people's own notices.
    const isLicence = /LICEN[CS]E/i.test(name) || name === 'package-lock.json';
    const lines = text.split('\n');
    const seenOnALine = new Set();
    lines.forEach((line, index) => {
      const at = index + 1;
      const excerpt = line.trim().slice(0, 160);
      for (const [what, pattern] of [...INFRASTRUCTURE, ...patterns]) {
        if (pattern.test(line)) {
          seenOnALine.add(what);
          report(path, at, what, excerpt);
        }
      }
      // The addresses in those notices are their authors' to publish.
      if (!isLicence) {
        for (const match of line.matchAll(EMAIL)) {
          const [address, domain] = match;
          if (RESERVED_DOMAIN.test(domain)) continue;
          if (PUBLISHED_ADDRESSES.has(address)) continue;
          if (NOT_AN_ADDRESS.test(domain) || /^\d/.test(address.split('@')[1])) continue;
          report(path, at, 'an e-mail address that is not on a reserved example domain', address);
        }
      }
      if (isStyle && /font|local\(/i.test(line)) {
        for (const match of line.matchAll(FONT_DECLARATION)) {
          const value = match[1] ?? match[2] ?? match[3] ?? '';
          for (const family of familiesOf(value)) {
            if (!FONT_FAMILIES.has(family.toLowerCase())) {
              report(path, at, 'a font family that is not on the allow-list', family);
            }
          }
        }
      }
    });
    // A listed pattern no single line holds may still be there across a line break.
    const pending = patterns.filter(([what]) => !seenOnALine.has(what));
    if (pending.length && lines.length < 20000) {
      const whole = joined(lines);
      for (const [what, pattern] of pending) {
        const found = pattern.exec(whole.text);
        if (found) {
          report(path, lineAt(whole.starts, found.index), `${what}, across a line break`, found[0].slice(0, 160));
        }
      }
    }
  }
  return findings;
}

/**
 * The text with its lines joined by one space, the comment mark at the start of a line
 * left out, and where each line begins in it: a name broken over two lines is whole here.
 */
function joined(lines) {
  const starts = [];
  let text = '';
  for (const line of lines) {
    starts.push(text.length);
    text += `${line.trim().replace(/^(?:\/\/+|\/\*+|\*+(?!\/)|#+|<!--)\s*/, '')} `;
  }
  return { text, starts };
}

/** The line a position of the joined text falls on, counted from 1. */
function lineAt(starts, position) {
  let at = 0;
  while (at + 1 < starts.length && starts[at + 1] <= position) at++;
  return at + 1;
}

const [sourceArgument = '.', buildArgument] = process.argv.slice(2);
const patterns = listedPatterns();
const targets = [[resolve(sourceArgument), false]];
if (buildArgument) targets.push([resolve(buildArgument), true]);

let total = 0;
for (const [root, isBuild] of targets) {
  if (!existsSync(root)) {
    console.error(`public-safety: ${root} does not exist.`);
    process.exit(2);
  }
  const findings = scan(root, { isBuild, patterns });
  total += findings.length;
  for (const { path, line, what, text } of findings) {
    console.log(`${isBuild ? 'build' : 'source'}: ${path}${line ? `:${line}` : ''}: ${what}: ${text}`);
  }
}

const withList = patterns.length
  ? `with ${patterns.length} listed patterns`
  : 'without a list of names (set PRIVATE_NAMES to add one)';
console.log(`public-safety: ${total} finding${total === 1 ? '' : 's'}, ${withList}.`);
process.exit(total ? 1 : 0);
