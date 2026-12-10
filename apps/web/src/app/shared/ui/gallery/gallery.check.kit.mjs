// What the parts of the gallery's browser check share: where
// the check runs, the browser, how the gallery is opened, and the list of what is found.
// See gallery.check.mjs for how to run it.
import { mkdirSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';

export const [base = 'http://localhost:4200', out = 'tmp/gallery/gallery'] = process.argv.slice(2);
const origin = new URL(base).origin;
const address = `${base.replace(/\/$/, '')}/dev/components`;

export const WIDTHS = [320, 390, 768, 1024, 1280, 1440];
export const PHONE = 720;
export const COMPACT = 1239;
/** A phone used by touch alone. */
export const TOUCH_PHONE = devices['Pixel 5'];

// The gallery is a page of components, and who is signed in does not matter to it. The
// check answers the shell's one profile request itself, as the shell's own check does,
// so that it needs the development server and nothing else.
const PERSON = {
  id: 'check-staff',
  email: 'check.staff@orbit360.test',
  displayName: 'Kolby Jay Webb',
  jobTitle: 'Senior Engineer',
  role: 'STAFF',
};

export const problems = [];
export const captures = [];
export const tally = { targets: 0, texts: 0, stops: 0, stopsBesideToasts: 0 };

mkdirSync(out, { recursive: true });
export const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });

/**
 * Opens the gallery in one theme, by having the browser emulate the device setting, as
 * a member of staff. Every request the page makes is kept in `requests`, so that a part
 * can show that a control sent nothing.
 */
export async function open(theme, width, options = {}) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    colorScheme: theme,
    ...options,
  });
  context.setDefaultTimeout(5000);
  const page = await context.newPage();
  const label = `${theme}/${width}`;
  const requests = [];
  page.on('pageerror', (error) => problems.push(`${label}: page error: ${String(error).slice(0, 200)}`));
  // The framework reports an error thrown inside a page through the console, not as a
  // page error, so the console is heard as well.
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`${label}: console error: ${message.text().slice(0, 200)}`);
  });
  page.on('request', (request) => {
    const url = request.url();
    requests.push(url);
    if (!url.startsWith(origin) && !url.startsWith('data:')) {
      problems.push(`${label}: a request left the origin: ${url}`);
    }
  });
  await page.route('**/api/v1/users/me', (route) =>
    route.fulfill({ json: { data: PERSON, meta: { requestId: 'gallery-check', timestamp: '2026-11-26T00:00:00.000Z' } } }),
  );
  await page.goto(address, { waitUntil: 'networkidle' });
  await page.locator('app-gallery h1').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  return { context, page, label, requests };
}

export const expect = (condition, message) => {
  if (!condition) problems.push(message);
};

/** Runs one part of the check. A part that cannot finish is a finding like any other, and the rest still runs. */
export async function run(part, theme) {
  try {
    await part(theme);
  } catch (error) {
    problems.push(`${theme}: ${part.name} could not finish: ${String(error).split('\n')[0]}`);
  }
}

/** The moment the framework takes to draw what an action changed. */
export const settle = (page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 40))));

export async function press(page, key) {
  await page.keyboard.press(key);
  await settle(page);
}

export async function click(locator) {
  await locator.click();
  await settle(locator.page());
}

export async function capture(target, name) {
  const path = `${out}/${name}.png`;
  await target.screenshot({ path, ...(target.viewportSize ? { fullPage: true } : {}) });
  captures.push(path);
}

/** The words of whatever has focus. */
export const active = (page) => page.evaluate(() => document.activeElement?.textContent?.trim());

/** The label of the field that has focus, or nothing when focus is not in a field. */
export const activeField = (page) =>
  page.evaluate(() => document.activeElement?.closest('app-field')?.querySelector('label')?.textContent?.trim() ?? null);
