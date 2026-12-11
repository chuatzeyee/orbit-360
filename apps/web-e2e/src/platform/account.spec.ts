import { localSql } from '../support/platform-site';
import {
  RUN,
  arrive,
  expect,
  expectClean,
  kept,
  orgUrl,
  persona,
  platformUrl,
  register,
  shot,
  signIn,
  test,
} from '../support/platform';

/** Empties the tab's storage for the origin of an address, from a file of the site that runs nothing. */
async function forget(
  page: import('@playwright/test').Page,
  address: string,
): Promise<void> {
  const file = new URL(platformUrl('version.json'));
  file.host = new URL(address).host;
  await page.goto(file.toString());
  await page.evaluate(() => sessionStorage.clear());
}

const signInHeading = { name: /^(Feedback, all the way round|360 peer review for your organisation)$/ } as const;

test('a sign-in that Google did not finish comes back to the sign-in page, which says so once', async ({
  browser,
}) => {
  const who = await persona(browser, 'refused');
  const { page } = who;
  await page.goto(platformUrl('auth/callback/?error=access_denied'));
  await expect(page.getByRole('heading', signInHeading)).toBeVisible();
  await expect(page.getByRole('main')).toContainText(
    'Google did not finish the sign-in',
  );
  // The tab is nobody's again, and holds nothing of a session.
  for (const key of ['orbit.mode', 'orbit.rt', 'orbit.pkce', 'orbit.notice']) {
    expect(await kept(page, key), key).toBeNull();
  }
  await page.reload();
  await expect(page.getByRole('heading', signInHeading)).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('did not finish');

  // A code with no sign-in begun in this tab is not exchanged for anything.
  await page.goto(platformUrl('auth/callback/?code=made-up'));
  await expect(page.getByRole('heading', signInHeading)).toBeVisible();
  expect(who.seen.requests.filter((url) => url.includes('/token'))).toEqual([]);
  await who.context.close();
});

test('the front door is Orbit’s alone: no organisation, no person, nothing to try out', async ({
  browser,
}) => {
  const who = await persona(browser, 'visitor');
  const { page } = who;
  for (const address of [
    platformUrl(),
    platformUrl('sign-in'),
    // An address nobody has registered reads the same as one somebody has.
    orgUrl(`nobody-${RUN}`),
    orgUrl(`nobody-${RUN}`, 'admin/users'),
  ]) {
    await page.goto(address);
    await expect(page.getByRole('heading', signInHeading), address).toBeVisible();
    await expect(page.locator('body'), address).not.toContainText(
      /demonstration|invented|choose a person|Larkfield|Copyright/i,
    );
    await expect(
      page.getByRole('button', { name: 'Continue with Google' }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /demonstration/i }),
    ).toHaveCount(0);
    const footer = page.locator('app-footer');
    await expect(footer).toContainText(
      'Orbit, an open source 360 peer review platform',
    );
    await expect(footer.getByRole('link')).toHaveText([
      'Orbit privacy',
      'Orbit terms',
    ]);
    // No organisation is named before anybody has signed in to one.
    await expect(
      page.locator('app-brand').filter({ visible: true }).first(),
    ).toHaveText('Orbit');
    await expect(page).toHaveTitle(/Orbit/);
  }
  // What the free service allows is said in figures, before anybody signs in.
  await page.goto(platformUrl());
  await expect(page.getByRole('main')).toContainText('People in an organisation');
  await shot(page, 'front-door');
  expectClean(who);
  await who.context.close();
});

test('where registration is for listed addresses only, an account not listed is told plainly and offered no form', async ({
  browser,
}) => {
  const who = await persona(browser, 'pia');
  const { page } = who;
  localSql('update app.platform_settings set listed_only = true');
  try {
    await signIn(who);
    const reason = 'Registration is by arrangement just now';
    await expect(page.getByRole('main')).toContainText(reason);
    await expect(
      page.getByRole('link', { name: 'Register an organisation' }),
    ).toHaveCount(0);

    // The address of the form itself shows the same sentence, and no form.
    await page.goto(platformUrl('register'));
    await expect(
      page.getByRole('heading', { name: 'Register an organisation' }),
    ).toBeVisible();
    await expect(page.getByRole('main')).toContainText(reason);
    await expect(page.getByLabel('Organisation name')).toHaveCount(0);
  } finally {
    localSql('update app.platform_settings set listed_only = false');
  }
  expectClean(who);
  await who.context.close();
});

test('a link cannot send a person who signs in to another site, nor sign out somebody who is signed in', async ({
  browser,
}) => {
  const SLUG = `fern-row-${RUN}`;
  const who = await persona(browser, 'odile');
  const { page } = who;
  const home = page.getByRole('heading', { level: 1, name: 'Dashboard' });
  await signIn(who);
  await page.getByRole('link', { name: 'Register an organisation' }).click();
  await register(page, { name: `Fern Row ${RUN}`, slug: SLUG });
  const before = who.seen.requests.filter((url) =>
    url.includes('grant_type=pkce'),
  ).length;

  // Each of these addresses once left the application after the sign-in, or tried to.
  // With one organisation, a sign-in in the root place ends in it, at its own address.
  const hostiles = [
    '/.//orbit360.invalid//https://elsewhere.invalid/login',
    '/.//orbit360.invalid//javascript:document.title=1',
    '//elsewhere.invalid/login',
    '/\\elsewhere.invalid/login',
  ];
  for (const hostile of hostiles) {
    await forget(page, platformUrl());
    await page.goto(
      platformUrl(`sign-in?returnTo=${encodeURIComponent(hostile)}`),
    );
    await page.getByRole('button', { name: 'Continue with Google' }).first().click();
    await page.waitForURL((url) => url.href.startsWith(orgUrl(SLUG)));
    await arrive(page);
    await expect(home, hostile).toBeVisible();
    expect(page.url(), hostile).toBe(orgUrl(SLUG, 'admin'));
  }
  // The same asked at the organisation's own address.
  for (const hostile of hostiles) {
    await forget(page, orgUrl(SLUG));
    await page.goto(
      orgUrl(SLUG, `sign-in?returnTo=${encodeURIComponent(hostile)}`),
    );
    await page.getByRole('button', { name: 'Continue with Google' }).first().click();
    await expect(home, hostile).toBeVisible();
    expect(page.url(), hostile).toBe(orgUrl(SLUG, 'admin'));
  }
  expect(
    who.seen.requests.filter(
      (url) => new URL(url).hostname === 'elsewhere.invalid',
    ),
  ).toEqual([]);

  // A link to the place a sign-in comes back to signs nobody out.
  for (const link of [
    'auth/callback/?error=x',
    'auth/callback/',
    'auth/callback/?code=planted',
  ]) {
    await page.goto(orgUrl(SLUG, link));
    await expect(home, link).toBeVisible();
    expect(await kept(page, 'orbit.mode'), link).toBe('platform');
    expect(await kept(page, 'orbit.rt'), link).not.toBeNull();
    expect(await kept(page, 'orbit.ws'), link).not.toBeNull();
  }
  // No code but those of the sign-ins begun here was ever exchanged.
  const begun = who.seen.requests.filter((url) =>
    url.includes('/auth/v1/authorize'),
  ).length;
  expect(
    who.seen.requests.filter((url) => url.includes('grant_type=pkce')).length,
  ).toBe(begun);
  expect(begun).toBeGreaterThan(before);
  await who.context.close();
});

test('a person takes a copy of an organisation, deletes it, and deletes their account; its address is then held', async ({
  browser,
}) => {
  const WORKSPACE = `Quill Yard ${RUN}`;
  const SLUG = `quill-yard-${RUN}`;
  const who = await persona(browser, 'noor');
  const { page } = who;
  await signIn(who);
  await page.getByRole('link', { name: 'Register an organisation' }).click();
  await register(page, { name: WORKSPACE, slug: SLUG });

  await page.goto(platformUrl('organisations'));
  await arrive(page);
  await expect(page.getByRole('list', { name: 'Organisations' })).toContainText(
    orgUrl(SLUG).replace(/^https?:\/\//, ''),
  );
  await page.getByText('Manage', { exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a copy' }).click();
  expect((await download).suggestedFilename()).toBe(`${WORKSPACE}.json`);

  const name = page.getByLabel(/Type the organisation.s name/);
  await name.fill('Quill');
  await page.getByRole('button', { name: 'Delete organisation' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Type the name exactly as it is shown',
  );
  // The only super administrator cannot leave: said in the page's words, beside the control.
  await page.getByRole('button', { name: 'Leave organisation' }).click();
  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'You are the only super administrator here. Make someone else one first, or delete the organisation',
  );
  // Deleting the account would delete this organisation too, and the page says so by name.
  await page.getByText('Delete your account', { exact: true }).click();
  await expect(page.getByRole('main')).toContainText(
    `An organisation with nobody else in it is deleted with everything it holds. You are a super administrator of ${WORKSPACE}`,
  );
  await page.getByText('Delete your account', { exact: true }).click();
  await name.fill(WORKSPACE);
  await page.getByRole('button', { name: 'Delete organisation' }).click();
  await expect(page.getByRole('main')).toContainText(
    'You are not in an organisation yet',
  );
  expect(await kept(page, 'orbit.ws')).toBeNull();

  // The address is nobody's now, and is not given to the next to ask: old links cannot be taken over.
  await page.getByRole('link', { name: 'Register an organisation' }).click();
  await page.getByLabel('Address').fill(SLUG);
  await expect(page.getByRole('main')).toContainText(
    'Another organisation has this address',
  );
  await page.goto(orgUrl(SLUG, 'admin/users'));
  await arrive(page);
  await expect(
    page.getByRole('heading', {
      name: 'You are not in an organisation at this address',
    }),
  ).toBeVisible();

  await page.goto(platformUrl('organisations'));
  await arrive(page);
  await page.getByText('Delete your account', { exact: true }).click();
  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('heading', signInHeading)).toBeVisible();
  for (const key of ['orbit.rt', 'orbit.mode', 'orbit.ws']) {
    expect(await kept(page, key), key).toBeNull();
  }
  expectClean(who);
  await who.context.close();
});
