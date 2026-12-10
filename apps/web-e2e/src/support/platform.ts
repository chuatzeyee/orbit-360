import {
  expect,
  test as base,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';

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

const rest = (): string => process.env['PLATFORM_REST_URL'] ?? '';
const auth = (): string => process.env['PLATFORM_AUTH_URL'] ?? '';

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
): Promise<Persona> {
  const context = await browser.newContext(options);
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
    seen.errors.push(`${message.text()} (${message.location().url})`);
  });
  page.on('pageerror', (error) => seen.errors.push(`Uncaught: ${error.message}`));
  return { name, address: addressOf(name), context, page, seen };
}

/** Presses "Continue with Google" on the sign-in page and waits until the sign-in has come back. */
export async function continueWithGoogle(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page).not.toHaveURL(/auth\/callback|sign-in/);
}

/** Opens the site at its front door and signs the persona in. */
export async function signIn({ page }: Persona): Promise<void> {
  await page.goto(platformUrl());
  await expect(
    page.getByRole('heading', { name: 'Sign in to Orbit' }),
  ).toBeVisible();
  await continueWithGoogle(page);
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
  const site = new URL(platformUrl()).origin;
  const elsewhere = who.seen.requests.filter(
    (url) =>
      !/^(data|blob|about):/.test(url) &&
      ![site, rest(), auth()].some((origin) => url.startsWith(origin)),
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
