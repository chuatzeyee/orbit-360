import { expect, siteUrl, test } from '../support/site';

/**
 * The sign-in page of the test-only build: its people are listed at once,
 * and it says what it is. Orbit's own two documents can be read by anybody.
 * What the shipped front door says is the `shipped` project's to walk.
 */
test('the test-only build lists its people at once and says what it is', async ({
  page,
}) => {
  await page.goto(siteUrl());
  await expect(
    page.getByRole('heading', { name: 'Choose a person to sign in as' }),
  ).toBeVisible();
  await expect(page.getByRole('contentinfo')).toContainText(
    'Demonstration mode',
  );
  await expect(page.getByRole('button', { name: /Google/ })).toHaveCount(0);

  for (const name of ['Orbit privacy', 'Orbit terms']) {
    await page.goto(siteUrl());
    await page.getByRole('contentinfo').getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  }

  // The account's own pages lead back to sign-in: nobody has an account here.
  for (const path of ['organisations', 'register', 'invitations', 'welcome']) {
    await page.goto(siteUrl(path));
    await expect(
      page.getByRole('heading', { name: 'Choose a person to sign in as' }),
    ).toBeVisible();
  }
});

test('inside another page’s frame nothing of Orbit is drawn', async ({ page }) => {
  await page.goto(siteUrl());
  await expect(
    page.getByRole('heading', { name: 'Choose a person to sign in as' }),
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
