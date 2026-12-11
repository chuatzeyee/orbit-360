import {
  RUN,
  addressOf,
  arrive,
  continueWithGoogle,
  expect,
  expectClean,
  kept,
  openFromMenu,
  orgUrl,
  persona,
  platformUrl,
  register,
  shot,
  signIn,
  signInAt,
  test,
  subdomains,
} from '../support/platform';

/**
 * One organisation with several super administrators, and what each of its
 * people meets at its address.
 */
const NAME = `Ember Wharf ${RUN}`;
const SLUG = `ember-wharf-${RUN}`;
const RENAMED = `Ember Wharf Guild ${RUN}`;
const COPYRIGHT = `Copyright 2027 Ember Wharf Guild ${RUN}`;
const PRIVACY = 'Ember Wharf keeps what its people write here and nothing more.';

const row = (page: import('@playwright/test').Page, name: string) =>
  page
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: new RegExp(name) }) });

test('an organisation has several super administrators, its people join at its address, and its name is whatever they make it', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const founder = await persona(browser, 'founder2');
  const second = await persona(browser, 'cass');
  const staff = await persona(browser, 'pim');
  const admin = founder.page;

  await test.step('the founder registers and adds a second super administrator, a manager and a member of staff from one list', async () => {
    await signIn(founder);
    await admin.getByRole('link', { name: 'Register an organisation' }).click();
    await register(admin, { name: NAME, slug: SLUG });
    await admin.getByRole('link', { name: 'Add several' }).click();
    await admin
      .getByRole('textbox')
      .first()
      .fill(
        [
          `Cass Ardent\t${addressOf('cass')}\tSuper administrator`,
          `Mirela Voss\t${addressOf('mirela')}\tManager`,
          `Pim Harrow\t${addressOf('pim')}\tStaff\t${addressOf('mirela')}`,
        ].join('\n'),
      );
    await admin.getByRole('button', { name: 'Add 3 people' }).click();
    await expect(admin.getByRole('main')).toContainText('3 people added');
  });

  await test.step('a list with a fault adds nobody, and says which row', async () => {
    await admin.getByRole('button', { name: 'Add more' }).click();
    await admin
      .getByRole('textbox')
      .first()
      .fill(
        [
          `Otis Lark\t${addressOf('otis')}\tStaff`,
          // Already in the organisation.
          `Pim Again\t${addressOf('pim')}\tStaff`,
        ].join('\n'),
      );
    await admin.getByRole('button', { name: /^Add 2 people/ }).click();
    await expect(admin.getByRole('main')).toContainText(/already/i);
    await shot(admin, 'list-refused');
    await openFromMenu(admin, 'People');
    await expect(admin.getByRole('main')).toContainText('4 people');
    await expect(admin.getByRole('main')).not.toContainText('Otis Lark');
  });

  await test.step('the second super administrator joins at the organisation’s address and makes the member of staff a manager', async () => {
    await signInAt(second, SLUG);
    if (subdomains()) {
      // Sent on from the organisation's site to the root's, which keeps its own
      // sign-in: the front door says in one line that this is a second step,
      // the mark that told it so is gone from the address, and registering is not offered.
      await expect(second.page.locator('.once-more')).toContainText(
        'Sign in once more to carry on',
      );
      expect(second.page.url()).not.toContain('onward');
      await expect(
        second.page.getByRole('button', { name: 'Register an organisation' }).first(),
      ).toHaveCount(0);
      await shot(second.page, 'once-more');
    }
    await arrive(second.page);
    await second.page
      .getByRole('button', { name: `Accept the invitation to ${NAME}` })
      .click();
    // The address is said once more before anything is joined.
    await expect(second.page.locator('[data-confirm]')).toContainText(orgUrl(SLUG).replace(/^https?:\/\//, ''));
    await second.page.getByRole('button', { name: 'Join', exact: true }).click();
    await second.page.waitForURL((url) => url.href.startsWith(orgUrl(SLUG)));
    await arrive(second.page);
    await openFromMenu(second.page, 'People');
    await second.page.getByRole('link', { name: /Pim Harrow/ }).first().click();
    await expect(
      second.page.getByRole('heading', { level: 1, name: 'Pim Harrow' }),
    ).toBeVisible();
    await second.page
      .getByLabel('Change role to')
      .selectOption({ label: 'Manager' });
    await second.page.getByRole('button', { name: 'Change role' }).click();
    await expect(second.page.locator('.pill.role')).toHaveText('Manager');
    await shot(second.page, 'person-role-changed');
    // The sign-in link handed out for one person is the organisation's own address too.
    await second.context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await second.page.getByRole('button', { name: 'Copy sign-in link' }).click();
    expect(
      await second.page.evaluate(() => navigator.clipboard.readText()),
    ).toBe(orgUrl(SLUG));
  });

  await test.step('the second super administrator renames the organisation, and everybody in it reads the new name', async () => {
    await openFromMenu(second.page, 'Organisation settings');
    await second.page.getByLabel('Organisation name').fill(RENAMED);
    await second.page.getByLabel(/^Copyright statement/).fill(COPYRIGHT);
    const editor = second.page.getByRole('textbox', {
      name: 'Privacy policy',
      exact: true,
    });
    await editor.click();
    await editor.press('ControlOrMeta+a');
    await editor.pressSequentially(PRIVACY);
    await second.page.getByRole('button', { name: 'Save changes' }).click();
    await expect(
      second.page.locator('app-brand').filter({ visible: true }).first(),
    ).toContainText(RENAMED);
    // The founder's tab reads it at its next load; the address has not moved.
    await admin.goto(orgUrl(SLUG, 'admin/users'));
    await expect(
      admin.locator('app-brand').filter({ visible: true }).first(),
    ).toContainText(RENAMED);
    await expect(admin).toHaveTitle(new RegExp(RENAMED));
    await expect(admin.locator('app-footer')).toContainText(COPYRIGHT);
    // The organisation's own policy is at its own address.
    await admin.goto(orgUrl(SLUG, 'privacy'));
    await expect(admin.getByRole('main')).toContainText(PRIVACY);
    await admin.goto(orgUrl(SLUG, 'admin/users'));
    await expect(row(admin, 'Pim Harrow')).toContainText('Manager');
    await expect(row(admin, 'Cass Ardent')).toContainText('Super administrator');
    await shot(admin, 'people-renamed');
  });

  await test.step('a person added opens a page of the organisation signed out, signs in, accepts and comes to the organisation', async () => {
    await staff.page.goto(orgUrl(SLUG, 'survey'));
    await expect(
      staff.page.getByRole('heading', {
        name: /^(Feedback, all the way round|360 peer review for your organisation)$/,
      }),
    ).toBeVisible();
    // Signed out, the address says nothing of whose it is: not its name, its copyright line or its policy.
    await expect(staff.page.locator('body')).not.toContainText('Ember Wharf');
    await expect(staff.page).not.toHaveTitle(/Ember Wharf/);
    await shot(staff.page, 'organisation-address-signed-out');
    await staff.page.goto(orgUrl(SLUG, 'privacy'));
    await expect(staff.page.getByRole('main')).toBeVisible();
    await expect(staff.page.locator('body')).not.toContainText('Ember Wharf');
    await staff.page.goto(orgUrl(SLUG, 'survey'));
    await continueWithGoogle(staff.page);
    await arrive(staff.page);
    await staff.page
      .getByRole('button', { name: `Accept the invitation to ${RENAMED}` })
      .click();
    // The address is said once more before anything is joined.
    await expect(staff.page.locator('[data-confirm]')).toContainText(orgUrl(SLUG).replace(/^https?:\/\//, ''));
    await staff.page.getByRole('button', { name: 'Join', exact: true }).click();
    await staff.page.waitForURL((url) => url.href.startsWith(orgUrl(SLUG)));
    await arrive(staff.page);
    await expect(staff.page.locator('app-rail')).toContainText('Pim Harrow');
    // Once in, signed out again and back by a deep link: the page asked for is the page reached.
    await staff.page.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(
      staff.page.getByRole('heading', {
        name: /^(Feedback, all the way round|360 peer review for your organisation)$/,
      }),
    ).toBeVisible();
    await staff.page.goto(orgUrl(SLUG, 'reports/team'));
    await staff.page.getByRole('button', { name: 'Continue with Google' }).first().click();
    await expect(staff.page).toHaveURL(orgUrl(SLUG, 'reports/team'));
    await expect(staff.page.locator('app-rail')).toContainText('Pim Harrow');
    // A manager is no administrator: the people of the organisation are not theirs to list.
    await staff.page.goto(orgUrl(SLUG, 'admin/users'));
    await expect(staff.page.getByRole('main')).not.toContainText('Cass Ardent');
  });

  await test.step('with another super administrator in place the founder may leave, and is then a stranger at the address with no way back', async () => {
    await admin.goto(platformUrl('organisations'));
    await arrive(admin);
    await admin.getByText('Manage', { exact: true }).click();
    await shot(admin, 'your-organisations');
    await admin.getByRole('button', { name: 'Leave organisation' }).click();
    await admin.getByRole('button', { name: 'Leave', exact: true }).click();
    await expect(admin.getByRole('main')).toContainText(
      'You are not in an organisation yet',
    );
    // Leaving deactivates the person: no invitation back is left, and the
    // address shows the one who left nothing of the organisation.
    await admin.goto(platformUrl('invitations'));
    await arrive(admin);
    await expect(admin.getByText('No invitations waiting')).toBeVisible();
    await shot(admin, 'invitation');
    await admin.goto(orgUrl(SLUG, 'admin/users'));
    await arrive(admin);
    await expect(
      admin.getByRole('heading', {
        name: 'You are not in an organisation at this address',
      }),
    ).toBeVisible();
    await expect(admin.locator('body')).not.toContainText('Ember Wharf');
    await shot(admin, 'not-a-member');
    expect(await kept(admin, 'orbit.ws')).toBeNull();
    // The organisation carries on under the other super administrator.
    // The one who left is among the deactivated, and can be asked back.
    await second.page.goto(orgUrl(SLUG, 'admin/users?status=ALL'));
    await expect(row(second.page, 'Founder2').locator('app-status')).toHaveText(
      'Deactivated',
    );
    await second.page.getByRole('link', { name: /Founder2/ }).first().click();
    await expect(
      second.page.getByRole('button', { name: 'Reactivate' }),
    ).toBeVisible();
    await shot(second.page, 'person-left');
    // A person who has not joined yet has their invitation withdrawn, after being asked once.
    await second.page.goto(orgUrl(SLUG, 'admin/users?status=ALL'));
    const waiting = second.page
      .getByRole('row')
      .filter({ has: second.page.locator('app-status', { hasText: 'Pending' }) })
      .first();
    await waiting.getByRole('link').first().click();
    await second.page.getByRole('button', { name: 'Withdraw invitation' }).click();
    await shot(second.page, 'person-withdraw');
    await second.page.getByRole('button', { name: 'Yes, withdraw' }).click();
    await expect(
      second.page.getByRole('button', { name: 'Reactivate' }),
    ).toBeVisible();
    // From inside the organisation the footer leads to the account's own pages.
    await expect(
      second.page.getByRole('contentinfo').getByRole('link', { name: 'Your organisations' }),
    ).toHaveAttribute('href', platformUrl('organisations'));
  });

  for (const who of [founder, second, staff]) {
    expectClean(who);
    await who.context.close();
  }
});
