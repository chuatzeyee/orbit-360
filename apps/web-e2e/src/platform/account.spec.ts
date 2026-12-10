import { localSql } from '../support/platform-site';
import {
  expect,
  expectClean,
  kept,
  persona,
  platformUrl,
  signIn,
  test,
} from '../support/platform';

const signInHeading = { name: 'Sign in to Orbit' } as const;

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
  // The tab is the demonstration's again, and holds nothing of a session.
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

test('the front door of a build that offers Google sign-in is Orbit\u2019s, and wears the demonstration only once that is asked for', async ({
  browser,
}) => {
  const who = await persona(browser, 'visitor');
  const { page } = who;
  await page.goto(platformUrl());
  await expect(page.getByRole('heading', signInHeading)).toBeVisible();
  const footer = page.locator('app-footer');
  const demonstration =
    /Demonstration mode|invented|Reset the demonstration|Copyright|Privacy policy|Terms of use/;
  await expect(footer).toContainText('Orbit, an open source 360 peer review platform');
  await expect(footer).not.toContainText(demonstration);
  await expect(footer.getByRole('link')).toHaveText(['Orbit privacy', 'Orbit terms']);
  // No company is named before anybody has chosen one.
  await expect(page.locator('app-company-mark')).toHaveText(['Orbit']);

  await page.getByRole('button', { name: 'Try the demonstration' }).click();
  await expect(footer).toContainText('Demonstration mode');
  await page.getByRole('button', { name: 'Back to sign-in' }).click();
  await expect(footer).not.toContainText(demonstration);
  expectClean(who);
  await who.context.close();
});

test('while Orbit is a preview, an account not arranged for is told plainly why it cannot create a workspace', async ({
  browser,
}) => {
  const who = await persona(browser, 'pia');
  const { page } = who;
  localSql('update app.platform_settings set preview = true');
  try {
    await page.goto(platformUrl());
    await expect(page.getByRole('note')).toContainText(
      'Preview instance. It shares its web address with other sites and has no backups. Do not enter real appraisals.',
    );
    await signIn(who);
    const reason = 'New workspaces are by arrangement while Orbit is in preview';
    await expect(page.getByRole('main')).toContainText(reason);
    await expect(
      page.getByRole('link', { name: 'Create a workspace' }),
    ).toHaveCount(0);

    // The address of the form itself shows the same sentence, and no form.
    await page.goto(platformUrl('workspaces/new'));
    await expect(
      page.getByRole('heading', { name: 'Create a workspace' }),
    ).toBeVisible();
    await expect(page.getByRole('status')).toContainText(reason);
    await expect(page.getByLabel('Workspace name')).toHaveCount(0);
  } finally {
    localSql('update app.platform_settings set preview = false');
  }
  expectClean(who);
  await who.context.close();
});

test('a link cannot send a person who signs in to another site, nor sign out somebody who is signed in', async ({
  browser,
}) => {
  const who = await persona(browser, 'odile');
  const { page } = who;
  const site = platformUrl();
  const home = page.getByRole('heading', { name: 'Set up your first cycle' });
  // With one workspace, the address asked for is where a sign-in ends.
  await signIn(who);
  await page.getByRole('link', { name: 'Create a workspace' }).click();
  await page.getByLabel('Workspace name').fill('Fern Row');
  await page.getByLabel('I agree to the Orbit terms').check();
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(home).toBeVisible();

  // Each of these addresses once left the application after the sign-in, or tried to.
  for (const hostile of [
    '/.//orbit360.invalid//https://elsewhere.invalid/login',
    '/.//orbit360.invalid//javascript:document.title=1',
    '//elsewhere.invalid/login',
    '/\\elsewhere.invalid/login',
  ]) {
    await page.evaluate(() => sessionStorage.clear());
    await page.goto(
      platformUrl(`sign-in?returnTo=${encodeURIComponent(hostile)}`),
    );
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await expect(home, hostile).toBeVisible();
    expect(page.url().startsWith(site), `${hostile} led to ${page.url()}`).toBe(
      true,
    );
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
    await page.goto(platformUrl(link));
    await expect(home, link).toBeVisible();
    expect(await kept(page, 'orbit.mode'), link).toBe('platform');
    expect(await kept(page, 'orbit.rt'), link).not.toBeNull();
    expect(await kept(page, 'orbit.ws'), link).not.toBeNull();
  }
  // Five sign-ins were begun here, and no code but theirs was ever exchanged.
  expect(
    who.seen.requests.filter((url) => url.includes('grant_type=pkce')).length,
  ).toBe(5);
  await who.context.close();
});

test('a person takes a copy of a workspace, deletes it, and deletes their account', async ({
  browser,
}) => {
  const WORKSPACE = 'Quill Yard';
  const who = await persona(browser, 'noor');
  const { page } = who;
  await signIn(who);
  await page.getByRole('link', { name: 'Create a workspace' }).click();
  await page.getByLabel('Workspace name').fill(WORKSPACE);
  await page.getByLabel('I agree to the Orbit terms').check();
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(
    page.getByRole('heading', { name: 'Set up your first cycle' }),
  ).toBeVisible();

  await page.goto(platformUrl('workspaces'));
  await page.getByText('Manage', { exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a copy' }).click();
  expect((await download).suggestedFilename()).toBe(`${WORKSPACE}.json`);

  const name = page.getByLabel(/Type the workspace name/);
  await name.fill('Quill');
  await page.getByRole('button', { name: 'Delete workspace' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Type the name exactly as it is shown',
  );
  // The only super administrator cannot leave: said in the page's words, beside the control.
  await page.getByRole('button', { name: 'Leave workspace' }).click();
  await page.getByRole('button', { name: 'Leave', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'You are the only super administrator here. Make someone else one first, or delete the workspace',
  );
  // Deleting the account would delete this workspace too, and the page says so by name.
  await page.getByText('Delete your account', { exact: true }).click();
  await expect(page.getByRole('main')).toContainText(
    `A workspace with nobody else in it is deleted with everything it holds. You are a super administrator of ${WORKSPACE}`,
  );
  await page.getByText('Delete your account', { exact: true }).click();
  await name.fill(WORKSPACE);
  await page.getByRole('button', { name: 'Delete workspace' }).click();
  await expect(page.getByRole('main')).toContainText(
    'You are not in a workspace yet',
  );
  expect(await kept(page, 'orbit.ws')).toBeNull();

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
