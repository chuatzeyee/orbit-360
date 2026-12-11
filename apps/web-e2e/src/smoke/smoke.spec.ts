import {
  GOOGLE_OFFERED,
  LANDING,
  SHEET,
  expect,
  inOrganisation,
  siteUrl,
  test,
} from '../support/site';

/**
 * The short check of a published site. It reads only: it changes nothing a
 * later visitor in the same browser would find. The fixture fails it when
 * any request leaves the site or the console reports an error. The site
 * holds no demonstration: nobody is listed, nothing is invented. At Orbit's
 * own address the front door is the whole account of the product, with the
 * ways in at its top and again at its end; at an organisation's it is the
 * plain sheet.
 */
const NOT_OPEN = 'Google sign-in is not open yet';

test('the site loads as Orbit alone: no organisation, no person, nothing to try', async ({
  page,
}) => {
  const response = await page.goto(siteUrl());
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  await expect(page.getByRole('banner')).toContainText('Orbit');
  await expect(page.getByRole('main')).toContainText('Register your organisation in Singapore');
  if (GOOGLE_OFFERED) {
    // Offered at the top of the page and again at its end.
    await expect(
      page.getByRole('button', { name: 'Continue with Google' }),
    ).toHaveCount(2);
    await expect(
      page.getByRole('button', { name: 'Continue with Google' }).first(),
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
  // What the free service allows is folded under the reasons to choose it.
  await page.locator('summary', { hasText: 'What the free service allows' }).click();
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
  for (const path of ['admin/cycles', 'register', 'o/some-organisation/', 'o/some-organisation/admin/users', 'o/some-organisation/admin/setup', 'o/some-organisation/survey/welcome']) {
    await page.goto(siteUrl(path));
    await expect(
      page.getByRole('heading', inOrganisation(path) ? SHEET : LANDING),
    ).toBeVisible();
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
