import { expect, siteUrl, test } from '../support/site';

/**
 * The site as it ships: Google sign-in is not yet offered. The page says so,
 * draws no button that could not work, and asks nobody anything (the fixture
 * fails the journey on any request that leaves the site). The demonstration
 * is whole, and Orbit's own two documents can be read by anybody.
 */
test('the shipped sign-in page says Google is not open yet, and the demonstration is one press away', async ({
  page,
}) => {
  await page.goto(siteUrl());
  await expect(
    page.getByRole('heading', { name: 'Sign in to Orbit' }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toContainText(
    'Google sign-in is not open yet',
  );
  // Nobody is told to use a Google account that cannot be used yet.
  await expect(page.getByRole('main')).not.toContainText(
    'Use your Google account',
  );
  await expect(page.getByRole('main')).toContainText(
    'Look round with invented people',
  );
  await expect(page.getByRole('button', { name: /Google/ })).toHaveCount(0);
  await expect(page.getByRole('main')).not.toContainText('Preview instance');

  for (const [link, heading] of [
    ['Orbit privacy', 'Orbit privacy'],
    ['Orbit terms', 'Orbit terms'],
  ]) {
    await page.goto(siteUrl());
    await page.getByRole('main').getByRole('link', { name: link }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: heading }),
    ).toBeVisible();
  }

  // The platform's own pages lead a tab of the demonstration back to sign-in.
  for (const path of ['workspaces', 'workspaces/new', 'invitations', 'welcome']) {
    await page.goto(siteUrl(path));
    await expect(
      page.getByRole('heading', { name: 'Sign in to Orbit' }),
    ).toBeVisible();
  }
  // So does the callback, when nobody began a sign-in: no code is sent anywhere.
  await page.goto(siteUrl('auth/callback/?code=made-up'));
  await expect(
    page.getByRole('heading', { name: 'Sign in to Orbit' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Try the demonstration' }).click();
  await expect(
    page.getByRole('heading', { name: 'Choose a person to sign in as' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Back to sign-in' }).click();
  await expect(
    page.getByRole('heading', { name: 'Sign in to Orbit' }),
  ).toBeVisible();
});

test('inside another page\u2019s frame nothing of Orbit is drawn', async ({ page }) => {
  await page.goto(siteUrl());
  await expect(
    page.getByRole('heading', { name: 'Sign in to Orbit' }),
  ).toBeVisible();
  await page.evaluate((address) => {
    const frame = document.createElement('iframe');
    frame.src = address;
    document.body.append(frame);
  }, siteUrl());
  const framed = page.frameLocator('iframe');
  await expect(framed.locator('body')).toHaveText(
    'Orbit does not open inside another page',
  );
  await expect(framed.getByRole('button')).toHaveCount(0);
});
