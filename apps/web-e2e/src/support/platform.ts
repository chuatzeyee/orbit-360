import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  expect,
  test as base,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';

import { withoutGuides } from './site';

/** What makes the invented accounts of one run its own: the local database is not emptied between runs. */
export const RUN =
  process.env['ORBIT_E2E_RUN'] ?? Math.random().toString(36).slice(2, 8);

/** The address of the site pointed at the local harness, ending in a slash. */
export function platformUrl(path = ''): string {
  const root = process.env['PLATFORM_BASE_URL'];
  if (!root) {
    throw new Error(
      'PLATFORM_BASE_URL is not set: run the journeys with --project=platform.',
    );
  }
  return root + path.replace(/^\//, '');
}

/** The domain the organisations' hosts hang under, or nothing in the path form. */
const baseDomain = (): string => process.env['PLATFORM_BASE_DOMAIN'] ?? '';

/** True when each organisation has a host of its own in this run; false when each is a folder of the site. */
export const subdomains = (): boolean => baseDomain() !== '';

/**
 * The address of a path in an organisation's place, in the form this run
 * walks: `<site>/o/<slug>/` or `http://<slug>.<base domain>/`.
 */
export function orgUrl(slug: string, path = ''): string {
  const inside = path.replace(/^\//, '');
  if (!subdomains()) {
    return platformUrl(`o/${slug}/${inside}`);
  }
  const root = new URL(platformUrl());
  return `${root.protocol}//${slug}.${root.host}${root.pathname}${inside}`;
}

/** True for an address of the site: the root place or, in the subdomain form, any organisation's host. */
function ofTheSite(url: string): boolean {
  const root = new URL(platformUrl());
  const asked = new URL(url);
  if (asked.origin === root.origin) {
    return true;
  }
  return (
    subdomains() &&
    asked.protocol === root.protocol &&
    asked.port === root.port &&
    asked.hostname.endsWith(`.${root.hostname}`)
  );
}

export const rest = (): string => process.env['PLATFORM_REST_URL'] ?? '';
const auth = (): string => process.env['PLATFORM_AUTH_URL'] ?? '';
/** The coach's function on this machine: the one address besides the two above a page may call. */
export const coachUrl = (): string => process.env['PLATFORM_COACH_URL'] ?? '';

/** The address the auth stub gives an invented account. */
export const addressOf = (persona: string): string =>
  `${persona}-${RUN}@personas.orbit.test`;

/** What a journey may ask about everything that happened in one person's browser. */
export interface Seen {
  /** Every address the browser asked the network for. */
  readonly requests: string[];
  /** Console errors and uncaught failures, less the expected ones. */
  readonly errors: string[];
  /** The text of every page looked at, to search for what must never be shown. */
  readonly pages: string[];
}

/** One invented person in a browser of their own. */
export interface Persona {
  readonly name: string;
  readonly address: string;
  readonly context: BrowserContext;
  readonly page: Page;
  readonly seen: Seen;
}

/**
 * A browser of its own for one invented account. The stub signs in whoever
 * the authorise navigation names, so the name is added to that navigation
 * here: the application itself knows nothing of test personas.
 */
export async function persona(
  browser: Browser,
  name: string,
  options: Parameters<Browser['newContext']>[0] = {},
  /** True for a browser that shows the welcome and the walkthroughs, as a new one does. */
  guides = false,
): Promise<Persona> {
  const context = await browser.newContext(options);
  if (!guides) {
    await withoutGuides(context);
  }
  const seen: Seen = { requests: [], errors: [], pages: [] };
  const deepLinks = new Set<string>();
  await context.route(
    (url) => url.pathname.endsWith('/auth/v1/authorize'),
    (route) => {
      const url = new URL(route.request().url());
      url.searchParams.set('test_persona', `${name}-${RUN}`);
      return route.continue({ url: url.toString() });
    },
  );
  context.on('request', (request) => seen.requests.push(request.url()));
  context.on('response', (response) => {
    // A static host answers a deep link with the application under status 404.
    if (
      response.status() === 404 &&
      response.request().resourceType() === 'document'
    ) {
      deepLinks.add(response.url());
    }
  });
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() !== 'error' || deepLinks.has(message.location().url)) {
      return;
    }
    // A refusal by the Data API is an answer the page handles; the browser still logs its status.
    if (message.location().url.startsWith(rest())) {
      return;
    }
    // So is a refusal by the coach's function: a ceiling reached is said on the page.
    if (coachUrl() !== '' && message.location().url.startsWith(coachUrl())) {
      return;
    }
    seen.errors.push(`${message.text()} (${message.location().url})`);
  });
  page.on('pageerror', (error) => seen.errors.push(`Uncaught: ${error.message}`));
  return { name, address: addressOf(name), context, page, seen };
}

/** Presses "Continue with Google" on the sign-in page and waits until the sign-in has come back. */
export async function continueWithGoogle(page: Page): Promise<void> {
  const from = new URL(page.url()).origin;
  await page.getByRole('button', { name: 'Continue with Google' }).first().click();
  // Back on the site and past the sign-in page, or carried on to another
  // place of the site (on hosts of their own a place is another origin, and
  // `arrive` signs in there).
  await page.waitForURL(
    (url) =>
      ofTheSite(url.href) &&
      (url.origin !== from || !/auth\/callback|sign-in/.test(url.pathname)),
  );
}

/** Opens the site at its front door and signs the persona in. */
export async function signIn({ page }: Persona): Promise<void> {
  await page.goto(platformUrl());
  await expect(
    page.getByRole('heading', { name: /^(Feedback, all the way round|360 peer review for your organisation)$/ }),
  ).toBeVisible();
  await continueWithGoogle(page);
}

/**
 * Carries a person across to another place. In the path form every place is
 * one origin and the tab's session goes along. In the subdomain form each
 * place is an origin of its own and a tab arrives there signed out, so the
 * person signs in once more; a tab that was there before is still signed in.
 */
export async function arrive(page: Page): Promise<void> {
  const google = page.getByRole('button', { name: 'Continue with Google' }).first();
  // Signed in: the shell offers Sign out, and the set-up, which takes the whole window, its Leave.
  const signedIn = page
    .getByRole('button', { name: 'Sign out' })
    .or(page.getByTestId('setup-leave'))
    .first();
  await expect(google.or(signedIn).first()).toBeVisible();
  if (await google.isVisible()) {
    await continueWithGoogle(page);
  }
}

/** Opens an organisation's own address and signs the persona in there, as the link an administrator hands out does. */
export async function signInAt(
  { page }: Persona,
  slug: string,
  path = '',
): Promise<void> {
  await page.goto(orgUrl(slug, path));
  await continueWithGoogle(page);
}

/**
 * Registers an organisation from the registration page, which must be open,
 * passes through the set-up it opens in, and waits until the person is among its people.
 */
export async function register(
  page: Page,
  {
    name,
    slug,
    logo = false,
  }: { readonly name: string; readonly slug: string; readonly logo?: boolean },
): Promise<void> {
  await expect(
    page.getByRole('heading', { level: 1, name: 'Register an organisation' }),
  ).toBeVisible();
  await page.getByLabel('Organisation name').fill(name);
  await page.getByLabel('Address').fill(slug);
  await expect(page.getByRole('main')).toContainText('This address is free');
  await expect(page.locator('.whole .url')).toHaveText(orgUrl(slug));
  if (logo) {
    await chooseLogo(page);
  }
  await page.getByLabel('Data protection officer').fill('Data Protection Officer');
  await page.getByLabel('Officer e-mail').fill('officer@orbit.test');
  await page.getByRole('checkbox', { name: 'This organisation is in Singapore' }).check();
  await page.getByRole('checkbox', { name: /^I accept the terms/ }).check();
  await page.getByRole('button', { name: 'Register organisation' }).click();
  await page.waitForURL((url) => url.href.startsWith(orgUrl(slug)));
  await arrive(page);
  // A new organisation opens in its set-up; these journeys leave it for the people.
  await expect(page).toHaveURL(orgUrl(slug, 'admin/setup?step=welcome'));
  await expect(
    page.getByRole('heading', { level: 1, name: 'Welcome' }),
  ).toBeVisible();
  await page.getByTestId('setup-leave').click();
  if (logo) {
    await expectLogoInHeader(page);
  }
  await openFromMenu(page, 'People');
  await expect(page).toHaveURL(orgUrl(slug, 'admin/users'));
  await expect(
    page.getByRole('heading', { level: 1, name: 'People' }),
  ).toBeVisible();
}

/** A wide picture drawn in the browser, to choose as a logo: a blue field with a white disc at its left. */
async function widePicture(
  page: Page,
): Promise<Buffer> {
  const address = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 320;
    const pen = canvas.getContext('2d');
    if (!pen) {
      return '';
    }
    pen.fillStyle = '#1d4ed8';
    pen.fillRect(0, 0, 640, 320);
    pen.fillStyle = '#ffffff';
    pen.beginPath();
    pen.arc(160, 160, 96, 0, Math.PI * 2);
    pen.fill();
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(address.split(',')[1] ?? '', 'base64');
}

/** Chooses the wide picture as the logo on the page shown, fills the square with it and uses it. */
export async function chooseLogo(page: Page): Promise<void> {
  await page.getByTestId('logo-file').setInputFiles({
    name: 'harbour.png',
    mimeType: 'image/png',
    buffer: await widePicture(page),
  });
  const sheet = dialog(page);
  await expect(sheet.getByRole('heading', { name: 'Logo' })).toBeVisible();
  await sheet.getByRole('radio', { name: 'Fill' }).click();
  await sheet.getByRole('button', { name: 'Use logo' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Change logo' }).locator('img'),
  ).toBeVisible();
}

/** The logo the page shows in its header: a picture that has loaded, square as it is stored. */
export async function expectLogoInHeader(
  page: Page,
): Promise<void> {
  const logos = page
    .locator('app-brand img[src^="data:image/png"]')
    .filter({ visible: true });
  await expect(logos.first()).toBeVisible();
  const size = await logos.first().evaluate((img: HTMLImageElement) => ({
    width: img.naturalWidth,
    height: img.naturalHeight,
  }));
  expect(size.width).toBeGreaterThan(0);
  expect(size.width).toBe(size.height);
}

/**
 * With `ORBIT_SHOTS` naming a folder, pictures the page there at a desk's
 * width and a phone's, named for the address form of the run, and checks
 * that nothing runs off the side at either. Without it, nothing happens.
 */
export async function shot(page: Page, name: string): Promise<void> {
  const folder = process.env['ORBIT_SHOTS'];
  if (!folder) {
    return;
  }
  mkdirSync(folder, { recursive: true });
  const form = subdomains() ? 'subdomain' : 'path';
  const before = page.viewportSize() ?? { width: 1440, height: 900 };
  for (const size of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.screenshot({
      path: join(folder, `${name}-${form}-${size.width}.png`),
      fullPage: true,
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `${name} at ${size.width}`).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize(before);
}

/** What the tab's own storage holds under a key. */
export const kept = (page: Page, key: string): Promise<string | null> =>
  page.evaluate((name) => sessionStorage.getItem(name), key);

/** Keeps the words of the page now shown, for the search at the end. */
export async function look({ page, seen }: Persona): Promise<void> {
  seen.pages.push(await page.locator('body').innerText());
}

/** Moves inside the application by its own navigation, as a person would. */
export async function openFromMenu(page: Page, name: string): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name, exact: true })
    .click();
}

/** The open dialog. */
export const dialog = (page: Page) => page.locator('dialog[open]');

/** Every request a persona's browser made went to the site or to the local harness, and no page logged an error. */
export function expectClean(who: Persona): void {
  const elsewhere = who.seen.requests.filter(
    (url) =>
      !/^(data|blob|about):/.test(url) &&
      !ofTheSite(url) &&
      ![rest(), auth(), coachUrl()].some((origin) => url.startsWith(origin)),
  );
  expect(elsewhere, `${who.name}: requests that left the harness`).toEqual([]);
  expect(
    who.seen.requests.filter((url) => new URL(url).pathname.includes('/api/')),
    `${who.name}: requests under the API prefix that reached the network`,
  ).toEqual([]);
  expect(who.seen.errors, `${who.name}: console errors`).toEqual([]);
}

export const test = base;
export { expect };
