import { expect, siteUrl, test } from '../support/site';

/**
 * The site as it ships, beyond the smoke: Google sign-in is not yet offered,
 * so every page of an account or of an organisation leads to the front door,
 * the page asks nobody anything (the fixture fails on any request that
 * leaves the site), and it fits a telephone.
 */
const FRONT_DOOR = { name: '360 peer review for your organisation' } as const;

test('every page that needs an account leads to the front door, old addresses too', async ({
  page,
}) => {
  for (const path of [
    'organisations',
    'invitations',
    'welcome',
    'workspaces',
    'workspaces/new',
    'reports',
    'o/some-organisation/reports',
  ]) {
    await page.goto(siteUrl(path));
    await expect(page.getByRole('heading', FRONT_DOOR), path).toBeVisible();
  }
  // No address of a demonstration is a page any more.
  await page.goto(siteUrl('demo/people'));
  await expect(
    page.getByRole('heading', { level: 1, name: 'Page not found' }),
  ).toBeVisible();
  // So does the callback, when nobody began a sign-in: no code is sent anywhere.
  await page.goto(siteUrl('auth/callback/?code=made-up'));
  await expect(page.getByRole('heading', FRONT_DOOR)).toBeVisible();
  // Nothing of an earlier build's demonstration is read from the browser.
  await page.evaluate(() =>
    localStorage.setItem('orbit360.demo.v2.state', '{"state":{"users":[]}}'),
  );
  await page.goto(siteUrl());
  await expect(page.getByRole('heading', FRONT_DOOR)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
});

test('Orbit’s own two documents can be read by anybody, and speak of organisations', async ({
  page,
}) => {
  for (const name of ['Orbit privacy', 'Orbit terms']) {
    await page.goto(siteUrl());
    await page.getByRole('contentinfo').getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('organisation');
    await expect(page.getByRole('main')).not.toContainText(/workspace|demonstration/i);
  }
});

for (const look of ['luminous', 'instrument', 'hybrid']) {
  test(`the front door fits a telephone in the ${look} look`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(
      (chosen) => localStorage.setItem('orbit360.look', chosen),
      look,
    );
    await page.goto(siteUrl());
    await expect(page.getByRole('heading', FRONT_DOOR)).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
