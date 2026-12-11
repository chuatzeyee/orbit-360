import { GOOGLE_OFFERED, expect, siteUrl, test } from '../support/site';

/**
 * The short check of a published site. It reads only: it changes nothing a
 * later visitor in the same browser would find. The fixture fails it when
 * any request leaves the site or the console reports an error. The site
 * holds no demonstration: nobody is listed, nothing is invented.
 */
const FRONT_DOOR = { name: '360 peer review for your organisation' } as const;
const NOT_OPEN = 'Google sign-in is not open yet';

test('the site loads as Orbit alone: no organisation, no person, nothing to try', async ({
  page,
}) => {
  const response = await page.goto(siteUrl());
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', FRONT_DOOR)).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('Orbit');
  await expect(page.getByRole('main')).toContainText('Register your organisation');
  if (GOOGLE_OFFERED) {
    await expect(
      page.getByRole('button', { name: 'Continue with Google' }),
    ).toBeVisible();
  } else {
    await expect(page.getByRole('main')).toContainText(NOT_OPEN);
    // No button is drawn that could not work, and nobody is listed.
    await expect(
      page.getByRole('button', { name: /Google|Register/ }),
    ).toHaveCount(0);
  }
  await expect(page.locator('body')).not.toContainText(
    /demonstration|invented|choose a person|copyright/i,
  );
  await expect(
    page.getByRole('table', { name: 'What the free service allows' }),
  ).toContainText('50');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    /noindex/,
  );
});

test('a deep link opened cold reaches its page, an organisation’s address included', async ({
  page,
}) => {
  const response = await page.goto(siteUrl('platform/privacy'));
  // The host has no file there: it serves the application as its 404 page.
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Orbit privacy' }),
  ).toBeVisible();
  for (const path of ['admin/cycles', 'register', 'o/some-organisation/', 'o/some-organisation/admin/users']) {
    await page.goto(siteUrl(path));
    await expect(page.getByRole('heading', FRONT_DOOR)).toBeVisible();
    if (!GOOGLE_OFFERED) {
      await expect(page.getByRole('main')).toContainText(NOT_OPEN);
    }
  }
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
