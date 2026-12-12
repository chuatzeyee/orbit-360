// Finishes a build for a static host that has no rewrite rules.
//   404.html      a copy of index.html, so that a deep link opens the application
//   auth/callback/index.html  the same copy, where sign-in comes back: a static host
//                 answers a folder's index with 200 and keeps the query
//   version.json  what was built and when, for the page that asks whether it is stale
// The pages may connect to themselves and to the platform's own host, read from
// platform.config.json in the output; where that configuration offers a Google
// sign-in the root element says so (data-sign-in="google"). ORBIT_PLATFORM_CONFIG names another
// configuration to put there first (the local test harness, for the journeys).
// A build that offers Google sign-in under a folder of a shared origin is refused
// (see below); ORBIT_ORIGIN_IS_OURS=yes lifts that.
//   assets/fonts/canela-*.woff2 and canela.css  only where ORBIT_FONTS_DIR names a
//                 folder that holds the four licensed cuts of the serif, which every
//                 title, name and big figure of the product is set in. They are never
//                 in the repository; without them the pages name the face, ask for no
//                 file and draw Fraunces, fitted to the same room.
// Usage: node tools/pages/finish-build.mjs [output folder]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const configFile = join(out, 'platform.config.json');
if (process.env.ORBIT_PLATFORM_CONFIG) {
  copyFileSync(resolve(process.env.ORBIT_PLATFORM_CONFIG), configFile);
}

// The hosts a page may call: its own, and those the configuration names.
function hosts() {
  if (!existsSync(configFile)) return [];
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  const origins = [config.supabaseUrl, config.authUrl, config.coachUrl]
    .filter((address) => typeof address === 'string')
    .map((address) => new URL(address))
    .filter(({ protocol }) => protocol === 'https:' || protocol === 'http:')
    .map(({ origin }) => origin);
  return [...new Set(origins)];
}

// Whether the configuration offers a Google sign-in. The pages read it from the
// document itself (data-sign-in on the root element), so the front door knows
// before it draws anything whether it is Orbit's or the demonstration's.
function googleOffered() {
  if (!existsSync(configFile)) return false;
  return JSON.parse(readFileSync(configFile, 'utf8')).googleEnabled === true;
}

// Where an organisation's pages are. With `"tenantForm": "subdomain"` and a
// `"baseDomain"` in the configuration each organisation has a host of its own
// (acme.<baseDomain>); otherwise each is a folder, o/<slug>/, of this site.
// The pages read it from the root element before anything is drawn.
function tenantStamp() {
  if (!existsSync(configFile)) return '';
  const { tenantForm, baseDomain } = JSON.parse(readFileSync(configFile, 'utf8'));
  if (tenantForm !== 'subdomain') return '';
  if (typeof baseDomain !== 'string' || !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(baseDomain)) {
    console.error(`${configFile} asks for subdomains without a baseDomain that reads as a host name.`);
    process.exit(1);
  }
  return ` data-tenant="subdomain" data-base-domain="${baseDomain}"`;
}

// The licensed display face. Its files live outside the repository; a build that is
// given them carries them and one stylesheet that declares them, linked from the
// document. A build that is not given them carries neither, so no page asks for a
// file that is not there and the next face of the stack is drawn.
const DISPLAY_FACE = 'Canela';
const DISPLAY_CUTS = [
  ['thin', 100],
  ['regular', 400],
  ['medium', 500],
  ['bold', 700],
];
const cutFile = (cut) => `canela-${cut}.woff2`;
const FACE_SHEET = 'assets/fonts/canela.css';
// Regular is on every page (the mark, the page's title) and Thin is the front door's
// first line, so both are fetched with the document; each file is about 10 kB.
// The face is declared font-display: swap, and what is drawn until its file arrives is
// the body face fitted to the cut's width and height (STAND_IN below): the words are
// there at once, on the lines they will keep, and a build that carries the face still
// never names, fetches or draws a second serif.
const PRELOADED = ['regular', 'thin'];
const FACE_LINK =
  PRELOADED.map(
    (cut) =>
      `<link rel="preload" href="assets/fonts/${cutFile(cut)}" as="font" type="font/woff2" crossorigin />`,
  ).join('') + `<link rel="stylesheet" href="${FACE_SHEET}" />`;
// The body face standing in for each cut while it loads: the weights it answers to (the
// way the browser would choose between the four cuts), the file, and the scale that
// makes a title of it as long as the cut's, measured in the browser. The face's 0.8
// and 0.2 of the em above and below the baseline are divided by that scale, which the
// browser applies to them as well.
const STAND_IN = 'Orbit Serif Stand-in';
const STAND_IN_CUTS = [
  ['100 399', 'regular', 87.1],
  ['400', 'regular', 91.8],
  ['401 500', 'medium', 93.4],
  ['501 900', 'semibold', 97.1],
];
const standInFaces = () =>
  STAND_IN_CUTS.flatMap(([weights, file, adjust]) =>
    ['normal', 'italic'].map(
      (style) =>
        `@font-face{font-family:'${STAND_IN}';font-style:${style};font-weight:${weights};font-display:swap;src:url('ibm-plex-sans-${file}.woff2') format('woff2');size-adjust:${adjust}%;ascent-override:${(8000 / adjust).toFixed(2)}%;descent-override:${(2000 / adjust).toFixed(2)}%;line-gap-override:0%}`,
    ),
  );

function displayFace() {
  const fonts = join(out, 'assets/fonts');
  // Whatever an earlier finish left is taken out first, so the step can be run twice.
  for (const [cut] of DISPLAY_CUTS) rmSync(join(fonts, cutFile(cut)), { force: true });
  rmSync(join(out, FACE_SHEET), { force: true });
  const from = process.env.ORBIT_FONTS_DIR;
  if (!from) return false;
  const folder = resolve(from);
  const missing = DISPLAY_CUTS.map(([cut]) => cutFile(cut)).filter(
    (file) => !existsSync(join(folder, file)),
  );
  if (missing.length > 0) {
    console.error(
      `ORBIT_FONTS_DIR is ${folder}, which lacks ${missing.join(', ')}. Give all four cuts of the display face, or unset ORBIT_FONTS_DIR to build without it.`,
    );
    process.exit(1);
  }
  mkdirSync(fonts, { recursive: true });
  for (const [cut] of DISPLAY_CUTS) {
    copyFileSync(join(folder, cutFile(cut)), join(fonts, cutFile(cut)));
  }
  writeFileSync(
    join(out, FACE_SHEET),
    // Each cut twice, the second time as its own italic: the face has none, and the
    // browser is not to slant one.
    DISPLAY_CUTS.flatMap(([cut, weight]) =>
      ['normal', 'italic'].map(
        (style) =>
          `@font-face{font-family:'${DISPLAY_FACE}';font-style:${style};font-weight:${weight};font-display:swap;src:url('${cutFile(cut)}') format('woff2')}`,
      ),
    )
      .concat(standInFaces())
      .join('\n') +
      // With the face's own files here, nothing else is to stand in for it as a serif
      // (apps/web/src/styles/_tokens.scss): the fitted body face is behind it instead.
      `\n:root{--font-serif-behind:'${STAND_IN}'}\n`,
  );
  return true;
}

const withDisplayFace = displayFace();
const allowed = hosts();
// Written whole each time, so finishing a build twice changes nothing.
const html = readFileSync(index, 'utf8')
  .replace(/connect-src [^;"]*/, ["connect-src 'self'", ...allowed].join(' '))
  .replace(/<html\b[^>]*>/, (tag) => {
    const plain = tag.replace(/\s+data-(sign-in|tenant|base-domain)="[^"]*"/g, '');
    return plain.replace(/>$/, `${googleOffered() ? ' data-sign-in="google"' : ''}${tenantStamp()}>`);
  })
  .replace(/\s*<link rel="preload" href="assets\/fonts\/canela-[a-z]+\.woff2"[^>]*>/g, '')
  .replace(/\s*<link rel="stylesheet" href="assets\/fonts\/canela\.css" \/>/g, '')
  .replace(/(\s*)<\/head>/, (end, space) =>
    withDisplayFace ? `${space}  ${FACE_LINK}${end}` : end,
  );
const base = /<base href="([^"]*)"/.exec(html)?.[1] ?? null;

// A site served from a folder shares its origin with every other folder of
// that host, and any page of the origin can read the tab's storage, where the
// session is kept. Google sign-in is therefore not finished into such a build
// unless whoever builds it says the origin is theirs alone (the local test
// harness says so).
if (googleOffered() && base !== '/' && process.env.ORBIT_ORIGIN_IS_OURS !== 'yes') {
  console.error(
    `Google sign-in is on in ${configFile}, but the site is built for the folder ${base} of an origin it may share. ` +
      'Serve Orbit from an origin of its own (base "/"), or set ORBIT_ORIGIN_IS_OURS=yes if every page of the origin is yours.',
  );
  process.exit(1);
}

writeFileSync(index, html);
copyFileSync(index, join(out, '404.html'));
mkdirSync(join(out, 'auth/callback'), { recursive: true });
copyFileSync(index, join(out, 'auth/callback/index.html'));
writeFileSync(
  join(out, 'version.json'),
  JSON.stringify({ version, commit: commit(), builtAt: new Date().toISOString(), base }, null, 2) + '\n',
);
console.log(
  `Finished ${out}: 404.html, auth/callback/index.html and version.json written (base ${base}; may connect to ${allowed.join(', ') || 'itself only'}; Google sign-in ${googleOffered() ? 'offered' : 'not offered'}; organisations ${tenantStamp() ? 'on hosts of their own' : 'at o/<slug>/'}; display face ${withDisplayFace ? 'carried' : 'not given, so the fallback is drawn'}).`,
);
