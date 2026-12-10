import { createDraftCycle } from '../support/cycle';
import {
  dialog,
  expect,
  openFromMenu,
  signInAs,
  signOut,
  siteUrl,
  storedState,
  test,
} from '../support/site';

const SEEDED = [
  'Spring feedback round',
  'Autumn feedback round',
  'New joiners check-in',
];
const ADDED = 'Kept across a reload';

interface Stored {
  readonly cycles: readonly { readonly name: string }[];
  readonly session: unknown;
}

test('a reload keeps what was changed, and the reset restores the seed', async ({
  page,
}) => {
  await signInAs(page, 'Priya Castellan');
  await createDraftCycle(page, { name: ADDED });

  await test.step('a reload keeps the person signed in and the change', async () => {
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: ADDED }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Priya Castellan/ }),
    ).toBeVisible();
    const names = (await storedState<Stored>(page)).cycles.map(
      (cycle) => cycle.name,
    );
    expect(names).toEqual(expect.arrayContaining([...SEEDED, ADDED]));
  });

  await test.step('the reset asks first, then restores the seed and signs out', async () => {
    await page.getByRole('button', { name: 'Reset the demonstration' }).click();
    await dialog(page)
      .getByRole('button', { name: /^\s*Reset/ })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Sign in to Orbit' }),
    ).toBeVisible();
    await signInAs(page, 'Priya Castellan');
    await openFromMenu(page, 'Cycles');
    const main = page.getByRole('main');
    for (const name of SEEDED) {
      await expect(main.getByRole('link', { name }).first()).toBeVisible();
    }
    await expect(main.getByText(ADDED)).toHaveCount(0);
    const stored = await storedState<Stored>(page);
    expect(stored.cycles.map((cycle) => cycle.name).sort()).toEqual(
      [...SEEDED].sort(),
    );
  });
});

test('a cold deep link to a report opens it, through the static host’s 404 page', async ({
  page,
  context,
}) => {
  await signInAs(page, 'Tomasz Vale');
  await openFromMenu(page, 'Reports');
  await page
    .locator('article')
    .filter({ hasText: 'Spring feedback round' })
    .getByRole('link', { name: 'Open report' })
    .click();
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { level: 1, name: 'Tomasz Vale' }),
  ).toBeVisible();
  const address = page.url();
  expect(address).toMatch(/\/reports\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/);

  await test.step('in a fresh tab, signed in', async () => {
    const tab = await context.newPage();
    const response = await tab.goto(address);
    // Run against the built site, the host has no file at this address.
    if (siteUrl().startsWith('http://127.0.0.1')) {
      expect(response?.status()).toBe(404);
    }
    await expect(
      tab
        .getByRole('main')
        .getByRole('heading', { level: 1, name: 'Tomasz Vale' }),
    ).toBeVisible();
    await expect(
      tab.getByRole('main').getByRole('region', { name: 'How to read this' }),
    ).toBeVisible();
    expect(tab.url()).toBe(address);
    await tab.close();
  });

  await test.step('signed out, the link leads to sign-in and then back to the report', async () => {
    await signOut(page);
    const tab = await context.newPage();
    await tab.goto(address);
    await tab.getByRole('button', { name: 'Try the demonstration' }).click();
    await expect(
      tab.getByRole('heading', { name: 'Choose a person to sign in as' }),
    ).toBeVisible();
    await tab.getByRole('button', { name: /^Tomasz Vale/ }).click();
    await expect(
      tab
        .getByRole('main')
        .getByRole('heading', { level: 1, name: 'Tomasz Vale' }),
    ).toBeVisible();
    expect(tab.url()).toBe(address);
    await tab.close();
  });
});

test('with storage refused, the demonstration is kept for the tab, across signing out', async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException(
        'The quota has been exceeded.',
        'QuotaExceededError',
      );
    };
  });
  await signInAs(page, 'Priya Castellan');
  await createDraftCycle(page, { name: ADDED });
  await openFromMenu(page, 'Cycles');
  await expect(
    page.getByRole('main').getByRole('link', { name: ADDED }).first(),
  ).toBeVisible();
  expect(await storedState(page)).toBeNull();
  // The visitor is told how long what they change will last.
  await expect(
    page.getByText(
      'This browser is not keeping the demonstration between visits. What you change lasts until this tab is closed.',
    ),
  ).toBeVisible();

  // Signing out loads the page afresh. What was changed is still there for
  // the next person, so the whole loop can be walked without storage.
  await signOut(page);
  await signInAs(page, 'Morgan Ellery');
  await openFromMenu(page, 'Cycles');
  await expect(
    page.getByRole('main').getByRole('link', { name: ADDED }).first(),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('main').getByRole('link', { name: ADDED }).first(),
  ).toBeVisible();
  expect(await storedState(page)).toBeNull();
});

test('a tab follows who another tab signs in as', async ({ page, context }) => {
  await signInAs(page, 'Morgan Ellery');
  await openFromMenu(page, 'Site settings');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Site settings' }),
  ).toBeVisible();

  const other = await context.newPage();
  await other.goto(page.url());
  await signOut(other);
  await signInAs(other, 'Kofi Mensah-Reid');

  // The first tab is no longer answered as the administrator it was drawn
  // for: it was loaded afresh when the other tab signed out, and shows the
  // sign-in page, with nothing of the page it held.
  await expect(
    page.getByRole('heading', { level: 1, name: 'Site settings' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Sign in to Orbit' }),
  ).toBeVisible();
  // Whoever is chosen there now is the person the other tab signed in as.
  await page.getByRole('button', { name: 'Try the demonstration' }).click();
  await expect(
    page.getByRole('button', { name: /^Kofi Mensah-Reid/ }),
  ).toBeVisible();
  await other.close();
});
