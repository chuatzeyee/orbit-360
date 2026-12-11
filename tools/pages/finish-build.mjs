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
// Usage: node tools/pages/finish-build.mjs [output folder]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
  const origins = [config.supabaseUrl, config.authUrl]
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

const allowed = hosts();
// Written whole each time, so finishing a build twice changes nothing.
const html = readFileSync(index, 'utf8')
  .replace(/connect-src [^;"]*/, ["connect-src 'self'", ...allowed].join(' '))
  .replace(/<html\b[^>]*>/, (tag) => {
    const plain = tag.replace(/\s+data-(sign-in|tenant|base-domain)="[^"]*"/g, '');
    return plain.replace(/>$/, `${googleOffered() ? ' data-sign-in="google"' : ''}${tenantStamp()}>`);
  });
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
  `Finished ${out}: 404.html, auth/callback/index.html and version.json written (base ${base}; may connect to ${allowed.join(', ') || 'itself only'}; Google sign-in ${googleOffered() ? 'offered' : 'not offered'}; organisations ${tenantStamp() ? 'on hosts of their own' : 'at o/<slug>/'}).`,
);
