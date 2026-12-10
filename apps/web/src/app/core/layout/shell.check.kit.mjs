// What the parts of the shell's browser check share: where
// the check runs, the two people it signs in as, the browser, and the list of findings.
// See shell.check.mjs for how to run it.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const [base = 'http://localhost:4200', out = 'tmp/shell-check'] =
  process.argv.slice(2);
export const origin = new URL(base).origin;
const here = dirname(fileURLToPath(import.meta.url));
export const webSrc = join(here, '../../..');
mkdirSync(out, { recursive: true });

export const THEMES = ['light', 'dark'];
export const WIDTHS = [320, 390, 768, 900, 1024, 1239, 1240, 1366, 1440, 1920];
export const BOUNDARIES = [720, 721, 899, 900, 1239, 1240, 1400, 1401]; // the rule, both sides
export const THEME_KEY = 'orbit360.theme';

// The signed-in person as the contract sends them (SignedInPerson).
export const ADMIN = {
  id: 'check-admin',
  username: 'check.admin',
  email: 'check.admin@orbit360.test',
  displayName: 'Maximilian Ferdinand von Adler Rosenthal',
  jobTitle: 'Principal Engineer',
  role: 'HR_ADMIN',
  passwordIsTemporary: false,
};
export const STAFF = {
  ...ADMIN,
  id: 'check-staff',
  username: 'check.staff',
  displayName: 'Kolby Jay Webb',
  jobTitle: 'Senior Engineer',
  role: 'STAFF',
};

export const failures = [];
export const notes = [];
export const expect = (ok, message) => {
  if (!ok) failures.push(message);
};

/**
 * Errors of the first build's own screens, each with the feature that owns the repair.
 * They are heard, and reported as notes: every other console error is a finding.
 */
const KNOWN_OF_THE_FIRST_BUILD = [
  {
    // An optimised build shortens the name before the full stop.
    words: 'ratees is not iterable',
    note: 'Reports of a cycle throws "summary.ratees is not iterable" (the first build\'s report dashboard; 006 rebuilds it)',
  },
];

function heardInConsole(label, text) {
  const known = KNOWN_OF_THE_FIRST_BUILD.find(({ words }) => text.includes(words));
  if (!known) failures.push(`${label}: console error: ${text.slice(0, 200)}`);
  else if (!notes.includes(known.note)) notes.push(known.note);
}

export const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
});

const META = { requestId: 'shell-check', timestamp: '2026-11-26T00:00:00.000Z' };
const NOBODY = {
  status: 401,
  json: {
    data: null,
    error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' },
    meta: META,
  },
};

/** A list with nothing in it, as the first build's pages are sent one. */
const NO_ITEMS = { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };

/**
 * A page on which `person` is signed in, or nobody when it is null, and which records
 * what leaves the origin. The check answers every request to the API itself, so it
 * needs no server and reads the same whether or not one is running. The three requests
 * of the session are answered as the server answers them: the public configuration, who
 * is signed in, and signing out, after which nobody is. Every other request is answered
 * with nothing in it: the check's person is a stand-in with no session, so a real
 * server would refuse each one as UNAUTHENTICATED and the signed-out dialog would
 * rightly cover the page the check is looking at.
 * A part that holds requests back itself says so with `holdsBack`, and the loads it
 * made fail are then not findings.
 */
export async function openAs(
  person,
  theme,
  width,
  { height = 900, holdsBack = false } = {},
) {
  const context = await browser.newContext({
    viewport: { width, height },
    colorScheme: theme,
  });
  const page = await context.newPage();
  // Light is the default whatever the device says, so the check
  // chooses "device" once, and the emulated colour scheme then gives the theme. A choice
  // the check makes later is kept, because this writes only where nothing is stored.
  await page.addInitScript((key) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, 'device');
  }, THEME_KEY);
  const label = `${theme} ${width}`;
  page.on('pageerror', (error) =>
    failures.push(`${label}: page error: ${error.message}`),
  );
  // The framework reports an error thrown inside a page through the console, not as a
  // page error, so the console is heard as well.
  page.on('console', (message) => {
    const text = message.text();
    const ownDoing = holdsBack && text.includes('net::ERR_FAILED');
    // A page learns that nobody is signed in from a refused request for the signed-in
    // person, which the browser reports in its console. That is how it is meant to work.
    const nobodySignedIn =
      text.includes('401') && message.location().url.endsWith('/api/v1/users/me');
    if (message.type() === 'error' && !ownDoing && !nobodySignedIn)
      heardInConsole(label, text);
  });
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(origin) && !/^(data|blob|about):/.test(url)) {
      failures.push(`${label}: a request left the origin: ${url}`);
    }
  });
  let signedIn = person;
  // Registered first, so that the three answers below are tried before it.
  await page.route('**/api/v1/**', (route) =>
    route.fulfill({
      json: {
        data: new URL(route.request().url()).pathname.endsWith(
          '/surveys/my-assignments',
        )
          ? []
          : NO_ITEMS,
        meta: META,
      },
    }),
  );
  await page.route('**/api/v1/public-config', (route) =>
    route.fulfill({
      json: {
        data: {
          signInProvider: 'LOCAL',
          environment: 'check',
          supportContact: null,
        },
        meta: META,
      },
    }),
  );
  await page.route('**/api/v1/users/me', (route) =>
    route.fulfill(
      signedIn ? { json: { data: signedIn, meta: META } } : NOBODY,
    ),
  );
  await page.route('**/api/v1/auth/sign-out', (route) => {
    signedIn = null;
    return route.fulfill({ json: { data: null, meta: META } });
  });
  return { context, page };
}

// The check stands on My surveys, which everyone may use. The root address leads each
// person to their own first page, which for an administrator is another one.
export async function load(page, path = '/survey') {
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
}

/** Moves inside the application without a full load, as a followed link does. */
export async function visit(page, path) {
  await page.evaluate((to) => {
    history.pushState({}, '', to);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(150);
}

/** The colour a token resolves to on this page, in the form computed styles use. */
export const colourOf = (page, token) =>
  page.evaluate((name) => {
    const probe = document.createElement('i');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, token);

export const sideways = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

/** Waits for something to become true on the page; it is a finding if it has not within two seconds. */
export async function settles(page, condition, argument, message) {
  try {
    await page.waitForFunction(condition, argument, { timeout: 2000 });
  } catch {
    failures.push(message);
  }
}

/** Follows a link of the application and waits for the page it leads to. */
export async function follow(page, link, path) {
  await link.click();
  await page
    .waitForURL((url) => url.pathname === path, { timeout: 5000 })
    .catch(() => undefined);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(150);
}
