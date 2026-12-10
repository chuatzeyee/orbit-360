import { expect, openFromMenu, signInAs, siteUrl, test } from '../support/site';

/**
 * The short check of a published site. It reads only: it changes nothing a
 * later visitor in the same browser would find. The fixture fails it when
 * any request leaves the site or the console reports an error.
 */
test('the site loads, the demonstration can be tried and a released report opens', async ({
  page,
}) => {
  const response = await page.goto(siteUrl());
  expect(response?.status()).toBe(200);
  await expect(
    page.getByRole('heading', { name: 'Sign in to Orbit' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Try the demonstration' }).click();
  await expect(
    page.getByRole('heading', { name: 'Choose a person to sign in as' }),
  ).toBeVisible();
  await expect(page.getByRole('main')).toContainText('This is a demonstration');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    /noindex/,
  );

  await signInAs(page, 'Tomasz Vale');
  await openFromMenu(page, 'Reports');
  await page.getByRole('link', { name: 'Open report' }).first().click();
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { level: 1, name: 'Tomasz Vale' }),
  ).toBeVisible();
  await expect(
    main.getByRole('region', { name: 'How to read this' }),
  ).toBeVisible();

  const looks = page.getByRole('radiogroup', { name: 'Look' });
  for (const look of [/^Instrument$/, /^Hybrid/, /^Luminous$/]) {
    await looks.getByRole('radio', { name: look }).click();
    await expect(looks.getByRole('radio', { name: look })).toBeChecked();
    await expect(main).toContainText('Tomasz Vale');
  }
});

test('a released report opens as Neue and turns a page', async ({ page }) => {
  await signInAs(page, 'Tomasz Vale');
  await openFromMenu(page, 'Reports');
  await page.getByRole('link', { name: 'Open report' }).first().click();
  await page
    .getByRole('radiogroup', { name: 'Report view' })
    .getByRole('radio', { name: 'Neue' })
    .click();
  const stage = page.locator('dialog.nv-stage[open]');
  const position = stage.locator('.nv-chrome--live .nv-pos__n b');
  await expect(position).toHaveText('1');
  await expect(stage.locator('section.nv-scene h2')).toContainText(
    'Tomasz Vale',
  );
  await page.keyboard.press('ArrowRight');
  await expect(position).toHaveText('2');
  await expect(stage.locator('section.nv-scene')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.nv-stage')).toHaveCount(0);
});

test('a deep link opened cold reaches its page', async ({ page }) => {
  const response = await page.goto(siteUrl('privacy'));
  // The host has no file there: it serves the application as its 404 page.
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Privacy policy' }),
  ).toBeVisible();
  await page.goto(siteUrl('admin/cycles'));
  await expect(
    page.getByRole('heading', { name: 'Sign in to Orbit' }),
  ).toBeVisible();
});

test('the build says what it is', async ({ request }) => {
  const response = await request.get(siteUrl('version.json'));
  expect(response.ok()).toBe(true);
  const version = (await response.json()) as {
    commit: unknown;
    builtAt: unknown;
  };
  expect(typeof version.builtAt).toBe('string');
});
