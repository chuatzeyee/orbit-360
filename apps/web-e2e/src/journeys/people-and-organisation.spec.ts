import { expect, openFromMenu, signInAs, signOut, test } from '../support/site';

const PERSON = 'Robin Ashdown';

test('a person is created, moved to a new Department, and can be chosen on the sign-in page', async ({
  page,
}) => {
  await signInAs(page, 'Priya Castellan');

  await test.step('a Department is added to a Division', async () => {
    await openFromMenu(page, 'Organisation');
    await page
      .getByRole('button', {
        name: 'Add Department to Product and Engineering (PE)',
      })
      .click();
    const form = page.getByRole('form', {
      name: 'Add Department to Product and Engineering (PE)',
    });
    await form.getByLabel('Name').fill('Research');
    await form.getByLabel('Code').fill('RES');
    await form.getByRole('button', { name: 'Add Department' }).click();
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
    // One field, whatever the level: every entry of the list by its path.
    await page
      .getByLabel(/^Structure/)
      .selectOption({ label: 'People and Operations' });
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

  await test.step('they are moved to the new Department, under a manager', async () => {
    await page.getByRole('link', { name: 'Edit details' }).click();
    await page
      .getByLabel(/^Structure/)
      .selectOption({ label: 'Product and Engineering / Research' });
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

test('the levels are renamed in Organisation settings and every page speaks the new words; with no levels, no page asks for one', async ({
  page,
}) => {
  await signInAs(page, 'Morgan Ellery');

  await test.step('a level is renamed, and People and Organisation say it', async () => {
    await openFromMenu(page, 'Organisation settings');
    const editor = page.locator('app-structure-editor');
    await editor.getByTestId('level-1').getByLabel('Name').fill('Region');
    await editor.getByTestId('level-1').getByLabel('Plural').fill('Regions');
    await editor.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Structure saved')).toBeVisible();

    await openFromMenu(page, 'People');
    const main = page.getByRole('main');
    await expect(main.getByRole('columnheader', { name: 'Region' })).toBeVisible();
    await expect(main.getByLabel('Region')).toContainText('All Regions');
    await expect(main).not.toContainText('Division');

    await openFromMenu(page, 'Organisation');
    await expect(page.getByRole('button', { name: 'Add Region', exact: true })).toBeVisible();
    await expect(page.getByRole('main')).not.toContainText('Division');
  });

  await test.step('a seventh level is not offered', async () => {
    await openFromMenu(page, 'Organisation settings');
    const editor = page.locator('app-structure-editor');
    const add = editor.getByRole('button', { name: 'Add level' });
    await add.click();
    await add.click();
    await add.click();
    await expect(editor.getByTestId('level-6')).toBeVisible();
    await expect(add).toBeDisabled();
    await page.reload();
  });

  await test.step('a level that holds entries is removed only after it says what goes and who moves', async () => {
    const editor = page.locator('app-structure-editor');
    for (const level of ['Team', 'Department', 'Region']) {
      await editor.getByRole('button', { name: `Remove ${level}` }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('This cannot be undone.');
      // It cannot be undone: Enter keeps the level, since focus starts on the way back.
      await expect(dialog.getByRole('button', { name: 'Keep it' })).toBeFocused();
      await expect(dialog).toContainText(
        level === 'Region' ? /left without a Region/ : /move(s)? up to their/,
      );
      await dialog.getByRole('button', { name: 'Remove' }).click();
      await expect(editor.getByRole('button', { name: `Remove ${level}` })).toHaveCount(0);
    }
    await expect(editor.getByTestId('level-1')).toHaveCount(0);
  });

  await test.step('with no levels, People has no column or filter for one and a person is asked for none', async () => {
    await openFromMenu(page, 'People');
    const main = page.getByRole('main');
    await expect(main.getByRole('columnheader', { name: 'Name' })).toBeVisible();
    await expect(main.getByRole('columnheader', { name: /Region|Unit/ })).toHaveCount(0);
    await expect(main.locator('select[name="unitId"]')).toHaveCount(0);
    await page.getByRole('link', { name: 'Add person' }).click();
    await expect(page.getByLabel('Role')).toBeVisible();
    await expect(page.locator('select[name="unitId"]')).toHaveCount(0);

    await openFromMenu(page, 'Organisation');
    await expect(page.getByRole('main')).toContainText('No levels');
    await expect(page.getByRole('link', { name: 'Add level' })).toBeVisible();
  });
});
