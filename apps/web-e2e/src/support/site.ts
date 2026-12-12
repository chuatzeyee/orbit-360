import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  expect,
  test as base,
  type BrowserContext,
  type Page,
} from '@playwright/test';

/** One answer of the backend that runs inside the page, as the page announced it. */
export interface Answered {
  readonly method: string;
  readonly path: string;
  readonly status: number;
  readonly body: unknown;
  /** The body as text, for a search through everything a person was given. */
  readonly text: string;
}

/** What a journey may ask about everything that happened in its browser. */
export interface Watch {
  /** Every address any page asked the network for. */
  readonly requests: string[];
  /** Console errors and uncaught failures, less the expected ones. */
  readonly errors: string[];
  /** Every answer the in-page backend gave, in order. */
  readonly answers: Answered[];
  /** Forgets the answers so far, to look at one person's reads alone. */
  forgetAnswers(): void;
}

/** The site's address, ending in a slash. Set by the global set-up or by the caller. */
export function siteUrl(path = ''): string {
  const root = process.env['BASE_URL'];
  if (!root) {
    throw new Error('BASE_URL is not set.');
  }
  return (root.endsWith('/') ? root : `${root}/`) + path.replace(/^\//, '');
}

const ANSWERED_EVENT = 'orbit360:answered';
/** Where a browser keeps what it has shown a person of the welcome and the walkthroughs. */
export const ONBOARDING_KEY = 'orbit360.onboarding.v1';

/**
 * Switches the welcome and the walkthroughs off in a browser, so a journey
 * about something else meets nothing unasked. A journey about them asks for
 * a browser with them on: `test.use({ guides: true })`.
 */
export async function withoutGuides(context: BrowserContext): Promise<void> {
  await context.addInitScript((key) => {
    try {
      if (localStorage.getItem(key) === null) {
        localStorage.setItem(key, JSON.stringify({ off: true }));
      }
    } catch {
      // A page with no storage shows nothing anyway.
    }
  }, ONBOARDING_KEY);
}
const SNAPSHOT_KEY = 'orbit360.demo.v3.state';

/**
 * A static host answers a deep link with the application under status 404,
 * and the browser reports that status as a console error. That one is
 * expected; every other console error fails the journey.
 */
async function watch(context: BrowserContext): Promise<Watch> {
  const requests: string[] = [];
  const errors: string[] = [];
  const answers: Answered[] = [];
  const deepLinks = new Set<string>();
  await context.exposeBinding('__orbit360Answered', (_source, text: string) => {
    const detail = JSON.parse(text) as Omit<Answered, 'text'>;
    answers.push({ ...detail, text });
  });
  await context.addInitScript((name) => {
    document.addEventListener(name, (event) => {
      const tell = (
        window as unknown as { __orbit360Answered?: (text: string) => void }
      ).__orbit360Answered;
      tell?.(JSON.stringify((event as CustomEvent).detail));
    });
  }, ANSWERED_EVENT);
  context.on('request', (request) => requests.push(request.url()));
  context.on('response', (response) => {
    if (
      response.status() === 404 &&
      response.request().resourceType() === 'document' &&
      response.url().startsWith(siteUrl())
    ) {
      deepLinks.add(response.url());
    }
  });
  const listen = (page: Page): void => {
    page.on('console', (message) => {
      if (message.type() !== 'error') {
        return;
      }
      if (deepLinks.has(message.location().url)) {
        return;
      }
      errors.push(`${message.text()} (${message.location().url})`);
    });
    page.on('pageerror', (error) => errors.push(`Uncaught: ${error.message}`));
  };
  context.pages().forEach(listen);
  context.on('page', listen);
  return {
    requests,
    errors,
    answers,
    forgetAnswers: () => {
      answers.length = 0;
    },
  };
}

/**
 * The service the shipped site may ask once Google sign-in is offered: its
 * configured Supabase project, and nothing else off the site.
 */
const SHIPPED = JSON.parse(
  readFileSync(
    join(__dirname, '../../../web/public/platform.config.json'),
    'utf8',
  ),
) as { supabaseUrl: string; googleEnabled: boolean };
export const GOOGLE_OFFERED = SHIPPED.googleEnabled;
const SERVICE = GOOGLE_OFFERED ? `${SHIPPED.supabaseUrl}/` : null;

/** Addresses that are not requests to anybody: the page's own data. */
const isLocal = (url: string): boolean =>
  url.startsWith('data:') || url.startsWith('blob:') || url === 'about:blank';

export const test = base.extend<{ watch: Watch; guides: boolean }>({
  guides: [false, { option: true }],
  watch: [
    async ({ context, guides }, use) => {
      if (!guides) {
        await withoutGuides(context);
      }
      const watching = await watch(context);
      await use(watching);
      const site = siteUrl();
      const elsewhere = watching.requests.filter(
        (url) =>
          !isLocal(url) &&
          !url.startsWith(site) &&
          !(SERVICE && url.startsWith(SERVICE)),
      );
      expect(elsewhere, 'requests that left the site').toEqual([]);
      expect(
        watching.requests.filter((url) => url.includes('/api/')),
        'requests under the API prefix that reached the network',
      ).toEqual([]);
      expect(watching.errors, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** The heading of the front door at Orbit's own address: the whole account of the product. */
export const LANDING = { level: 1, name: 'Feedback, all the way round' } as const;
/** The heading of the plain sign-in sheet, at an organisation's address. */
export const SHEET = {
  level: 1,
  name: '360 peer review for your organisation',
} as const;
/** Either of the two, where a journey only needs to know that nobody is signed in. */
export const FRONT_DOOR_EITHER = {
  level: 1,
  name: /^(Feedback, all the way round|360 peer review for your organisation)$/,
} as const;
/** True for an address inside an organisation's place, where the front door is the plain sheet. */
export const inOrganisation = (path: string): boolean => path.startsWith('o/');

/** The demonstration's stored state, as the page's storage holds it. */
export async function storedState<T = Record<string, unknown[]>>(
  page: Page,
): Promise<T> {
  // The snapshot is written a moment after a change.
  return page.evaluate((key) => {
    const text = localStorage.getItem(key);
    return text ? JSON.parse(text).state : null;
  }, SNAPSHOT_KEY) as Promise<T>;
}

const signOutButton = (page: Page) =>
  page.getByRole('button', { name: 'Sign out' }).first();
/** The sign-in page of the test-only build: its list of invented people. */
const chooser = (page: Page) =>
  page.getByRole('heading', { name: 'Choose a person to sign in as' });

/** Opens the site at its front door, signs out whoever is signed in and chooses a person. */
export async function signInAs(page: Page, name: string): Promise<void> {
  await page.goto(siteUrl());
  await expect(chooser(page).or(signOutButton(page)).first()).toBeVisible();
  if (!(await chooser(page).isVisible())) {
    await signOutButton(page).click();
  }
  await expect(chooser(page)).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(chooser(page)).toBeHidden();
  await expect(signOutButton(page)).toBeVisible();
}

/** Signs out, which leads to the list of people again. */
export async function signOut(page: Page): Promise<void> {
  await signOutButton(page).click();
  await expect(chooser(page)).toBeVisible();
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
