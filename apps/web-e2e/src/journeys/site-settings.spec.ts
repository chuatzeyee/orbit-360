import {
  expect,
  openFromMenu,
  signInAs,
  signOut,
  siteUrl,
  test,
} from '../support/site';

const COMPANY = 'Harbour and Quill';
const COPYRIGHT = 'Copyright 2027 Harbour and Quill, also invented';
const PRIVACY = 'We keep what the journey wrote here and nothing more.';
const TERMS = 'Use it kindly, as the journey asks.';
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#1d4ed8"/><circle cx="16" cy="16" r="7" fill="#fff"/></svg>`;

test('the super administrator sets the name, logo, copyright line and both policies, and a visitor sees them', async ({
  page,
  context,
}) => {
  await test.step('an HR administrator is not offered the page', async () => {
    await signInAs(page, 'Priya Castellan');
    await expect(
      page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Cycles' }),
    ).toBeVisible();
    await expect(
      page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Site settings' }),
    ).toHaveCount(0);
  });

  await test.step('the super administrator changes everything and saves', async () => {
    await signInAs(page, 'Morgan Ellery');
    await openFromMenu(page, 'Site settings');
    await page.getByLabel('Company name').fill(COMPANY);
    await page
      .getByRole('group', { name: 'Company logo' })
      .locator('input[type="file"]')
      .setInputFiles({
        name: 'harbour.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from(LOGO),
      });
    await expect(
      page.getByRole('group', { name: 'Company logo' }).locator('img'),
    ).toBeVisible();
    await page.getByLabel(/^Copyright statement/).fill(COPYRIGHT);
    for (const [policy, words] of [
      ['Privacy policy', PRIVACY],
      ['Terms of use', TERMS],
    ] as const) {
      const editor = page.getByRole('textbox', { name: policy, exact: true });
      await editor.click();
      await editor.press('ControlOrMeta+a');
      await editor.pressSequentially(words);
    }
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(
      page.getByRole('button', { name: 'Save changes' }),
    ).toBeDisabled();
    // The header takes the new name at once.
    await expect(
      page.getByRole('banner').or(page.locator('header')).first(),
    ).toContainText(COMPANY);
  });

  await test.step('signed out, the sign-in page and the footer show them', async () => {
    await signOut(page);
    await expect(page.getByRole('main')).toContainText(COMPANY);
    const logos = page.locator('img[src^="data:image/svg+xml"]');
    await expect(logos.first()).toBeVisible();
    expect(
      await logos.first().evaluate((img: HTMLImageElement) => img.naturalWidth),
    ).toBeGreaterThan(0);
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText(COPYRIGHT);
    await expect(
      footer.getByRole('link', { name: 'Privacy policy' }),
    ).toBeVisible();
    await expect(
      footer.getByRole('link', { name: 'Terms of use' }),
    ).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(COMPANY));
  });

  await test.step('the policies open by deep link in a fresh tab', async () => {
    for (const [address, heading, words] of [
      ['privacy', 'Privacy policy', PRIVACY],
      ['terms', 'Terms of use', TERMS],
    ] as const) {
      const tab = await context.newPage();
      const response = await tab.goto(siteUrl(address));
      // A static host has no such file: the application arrives under 404.
      expect([200, 404]).toContain(response?.status());
      await expect(
        tab.getByRole('heading', { level: 1, name: heading }),
      ).toBeVisible();
      await expect(tab.getByRole('main')).toContainText(words);
      await expect(tab.getByRole('contentinfo')).toContainText(COPYRIGHT);
      await tab.close();
    }
  });

  await test.step('a reload keeps them', async () => {
    await page.reload();
    await expect(page.getByRole('main')).toContainText(COMPANY);
    await expect(page.getByRole('contentinfo')).toContainText(COPYRIGHT);
  });
});
