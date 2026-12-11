import { expect, openFromMenu, signInAs, signOut, test } from '../support/site';

const PERSON = 'Robin Ashdown';

test('a person is created, moved to a new Branch, and can be chosen on the sign-in page', async ({
  page,
}) => {
  await signInAs(page, 'Priya Castellan');

  await test.step('a Branch is added to a Division', async () => {
    await openFromMenu(page, 'Organisation');
    await page
      .getByRole('button', {
        name: 'Add Branch to Product and Engineering (PE)',
      })
      .click();
    const form = page.getByRole('form', {
      name: 'Add Branch to Product and Engineering (PE)',
    });
    await form.getByLabel('Name').fill('Research');
    await form.getByLabel('Code').fill('RES');
    await form.getByRole('button', { name: 'Add Branch' }).click();
    await expect(
      page.getByRole('button', { name: 'Rename Research (RES)' }),
    ).toBeVisible();
  });

  await test.step('the person is created in another Division', async () => {
    await openFromMenu(page, 'People');
    await page.getByRole('link', { name: 'Add person' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Add person' }),
    ).toBeVisible();
    await page.getByLabel('Username', { exact: true }).fill('robin.ashdown');
    await page.getByLabel('Display name').fill(PERSON);
    await page
      .getByLabel('E-mail address')
      .fill('robin.ashdown@larkfield.example');
    await page.getByLabel(/^Job title/).fill('Analyst');
    await page
      .getByLabel(/^Division/)
      .selectOption({ label: 'People and Operations (PO)' });
    await page.getByLabel('Role').selectOption({ label: 'Staff' });
    await page.getByRole('button', { name: 'Add person' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: PERSON }),
    ).toBeVisible();
    await expect(page.getByRole('main')).toContainText(
      'People and Operations (PO)',
    );
    // No password is made or shown: there are none in the demonstration.
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  });

  await test.step('they are moved to the new Branch, under a manager', async () => {
    await page.getByRole('link', { name: 'Edit details' }).click();
    await page
      .getByLabel(/^Division/)
      .selectOption({ label: 'Product and Engineering (PE)' });
    await page.getByLabel(/^Branch/).selectOption({ label: 'Research (RES)' });
    await page.getByRole('searchbox', { name: 'Manager' }).fill('Ines');
    await page.getByRole('radio', { name: /Ines Okafor/ }).check();
    await page.getByRole('button', { name: 'Save changes' }).click();
    // A new manager can read their released reports, so the change is confirmed.
    await page
      .getByRole('dialog', { name: /Change Robin Ashdown.s manager/ })
      .getByRole('button', { name: 'Change manager' })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: PERSON }),
    ).toBeVisible();
    const details = page.getByRole('region', { name: 'Details' });
    await expect(details).toContainText('Product and Engineering (PE)');
    await expect(details).toContainText('Research (RES)');
    await expect(
      page.getByRole('region', { name: 'Reporting line' }),
    ).toContainText('Ines Okafor');
  });

  await test.step('the organisation list counts them where they now are', async () => {
    await openFromMenu(page, 'Organisation');
    const branch = page
      .getByRole('listitem')
      .filter({
        has: page.getByRole('button', { name: 'Rename Research (RES)' }),
      })
      .last();
    await expect(branch).toContainText('1 person');
  });

  await test.step('they appear in the sign-in list and can sign in', async () => {
    await signOut(page);
    const choice = page.getByRole('button', { name: new RegExp(`^${PERSON}`) });
    await expect(choice).toBeVisible();
    await expect(choice).toContainText('Analyst, PE');
    await choice.click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'My feedback' }),
    ).toBeVisible();
    // Signed in as them: the account in the rail carries the name.
    await expect(
      page.getByRole('button', { name: new RegExp(`^${PERSON}`) }),
    ).toBeVisible();
  });
});
