import type { Browser, Page } from '@playwright/test';
import { answerAndSubmit } from '../support/answering';
import {
  activate,
  addAssignment,
  addReviewee,
  createDraftCycle,
  generateAssignments,
} from '../support/cycle';
import {
  addressOf,
  dialog,
  expect,
  expectClean,
  kept,
  look,
  openFromMenu,
  persona,
  platformUrl,
  signIn,
  test,
  type Persona,
} from '../support/platform';

const WORKSPACE = 'Larkfield Works';
const SECOND = 'Larkfield Pilot';
const SURVEY = 'Working together';
const CYCLE = 'Winter feedback round';
const REVIEWEE = 'Ines Okafor';

/** The people the administrator adds, by the persona that will sign in as each. */
const PEOPLE = [
  { persona: 'helena', name: 'Helena Brook', role: 'Manager', manager: null },
  { persona: 'ines', name: REVIEWEE, role: 'Staff', manager: 'Helena' },
  { persona: 'tomasz', name: 'Tomasz Vale', role: 'Staff', manager: 'Helena' },
  { persona: 'kofi', name: 'Kofi Mensah-Reid', role: 'Staff', manager: 'Helena' },
  { persona: 'mei', name: 'Mei Tanaka-Wells', role: 'Staff', manager: 'Helena' },
  // Declines: the workspace only ever sees this person as pending.
  { persona: 'dara', name: 'Dara Quill', role: 'Staff', manager: null },
] as const;

/** Who answers, and what. */
const REVIEWERS = [
  { persona: 'ines', rating: 4, comment: 'My own view, steady.' },
  { persona: 'helena', rating: 4, comment: 'From her manager, clear.' },
  { persona: 'tomasz', rating: 4, comment: 'A peer says, dependable.' },
  { persona: 'kofi', rating: 5, comment: 'A peer says, generous.' },
  { persona: 'mei', rating: 4, comment: 'A peer says, thoughtful.' },
] as const;

/**
 * What no page of the platform may show: the demonstration's footer line and
 * its reset, and the controls of features the platform has no counterpart
 * for (passwords, questionnaire pictures, spreadsheet files, several
 * reviewees in one form).
 */
const NEVER_SHOWN =
  /Demonstration mode|Reset the demonstration|invented|Reset password|Unlock|Temporary password|Add picture|XLSX|Give feedback to several/;

async function addPerson(
  page: Page,
  person: (typeof PEOPLE)[number],
): Promise<void> {
  await openFromMenu(page, 'People');
  await page.getByRole('link', { name: 'Add person' }).first().click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Add person' }),
  ).toBeVisible();
  await expect(page.getByRole('main')).toContainText(
    'The Google address this person signs in with',
  );
  await page
    .getByLabel('Username', { exact: true })
    .fill(person.name.toLowerCase().replace(/[^a-z]+/g, '.'));
  await page.getByLabel('Display name').fill(person.name);
  await page.getByLabel('E-mail address').fill(addressOf(person.persona));
  if (person.manager) {
    await page.getByRole('searchbox', { name: 'Manager' }).fill(person.manager);
    await page.getByRole('radio', { name: new RegExp(person.manager) }).check();
  }
  await page.getByLabel('Role').selectOption({ label: person.role });
  await page.getByRole('button', { name: 'Add person' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: person.name }),
  ).toBeVisible();
  // No password is made or shown: Orbit keeps none.
  await expect(dialog(page)).toHaveCount(0);
}

const statusOf = (page: Page, name: string) =>
  page
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader', { name: new RegExp(name) }) })
    .locator('app-status');

test('a workspace from its first sign-in to the reviewee reading the report', async ({
  browser,
}) => {
  test.setTimeout(600_000);
  const people = new Map<string, Persona>();
  const as = async (name: string, from: Browser = browser): Promise<Persona> => {
    const known = people.get(name) ?? (await persona(from, name));
    people.set(name, known);
    return known;
  };
  const ada = await as('ada');
  const admin = ada.page;

  await test.step('a new account signs in, lands on welcome and creates a workspace', async () => {
    await signIn(ada);
    await expect(
      admin.getByRole('heading', { name: 'Welcome to Orbit' }),
    ).toBeVisible();
    await expect(admin.getByRole('main')).toContainText(
      `No workspace has added ${ada.address} yet`,
    );
    await expect(admin).toHaveURL(/\/welcome$/);
    // The code is spent and gone from the address; the secret is spent too.
    expect(await kept(admin, 'orbit.pkce')).toBeNull();
    expect(await kept(admin, 'orbit.rt')).not.toBeNull();
    expect(await kept(admin, 'orbit.mode')).toBe('platform');
    await look(ada);

    await admin.getByRole('link', { name: 'Create a workspace' }).click();
    await admin.getByLabel('Workspace name').fill(WORKSPACE);
    await admin.getByRole('button', { name: 'Create workspace' }).click();
    await expect(admin.getByText('Tick the box to agree')).toBeVisible();
    await admin.getByLabel('I agree to the Orbit terms').check();
    await look(ada);
    await admin.getByRole('button', { name: 'Create workspace' }).click();
    await expect(
      admin.getByRole('heading', { name: 'Set up your first cycle' }),
    ).toBeVisible();
    await expect(admin.locator('app-rail')).toContainText(
      WORKSPACE,
    );
    await look(ada);
  });

  await test.step('the administrator adds six people, each by a Google address', async () => {
    for (const person of PEOPLE) {
      await addPerson(admin, person);
    }
    // Orbit sends nothing: the administrator is handed the link to pass on.
    await expect(admin.getByRole('main')).toContainText(
      'They sign in with the Google account for',
    );
    await expect(
      admin.getByRole('button', { name: 'Copy sign-in link' }),
    ).toBeVisible();
    await openFromMenu(admin, 'People');
    for (const person of PEOPLE) {
      await expect(statusOf(admin, person.name)).toHaveText('Pending');
    }
    await look(ada);
  });

  await test.step('five accept in their own browsers, and each lands in the workspace', async () => {
    for (const person of PEOPLE.filter((each) => each.persona !== 'dara')) {
      const who = await as(person.persona);
      await signIn(who);
      await expect(
        who.page.getByRole('heading', { name: 'Invitations' }),
      ).toBeVisible();
      const main = who.page.getByRole('main');
      await expect(main).toContainText(
        `People who entered ${who.address} as yours`,
      );
      await expect(main).toContainText(WORKSPACE);
      await expect(main).toContainText(`As ${person.role}`);
      await expect(main).toContainText(`Added by ${ada.address}`);
      await look(who);
      await who.page
        .getByRole('button', { name: `Accept the invitation to ${WORKSPACE}` })
        .click();
      // The only invitation: the workspace opens at once.
      await expect(
        who.page.getByRole('button', { name: 'Sign out' }).first(),
      ).toBeVisible();
      await expect(who.page.locator('app-rail')).toContainText(
        person.name,
      );
      await look(who);
    }
  });

  await test.step('one declines, and the workspace sees that person as pending and nothing more', async () => {
    const dara = await as('dara');
    await signIn(dara);
    await dara.page
      .getByRole('button', { name: `Decline the invitation to ${WORKSPACE}` })
      .click();
    await expect(dara.page.getByText('No invitations waiting')).toBeVisible();
    await expect(dara.page.getByRole('main')).not.toContainText(WORKSPACE);
    // What was declined can still be found, and accepted after all.
    await dara.page.getByRole('button', { name: 'Show declined' }).click();
    await expect(
      dara.page.getByRole('button', {
        name: `Accept the invitation to ${WORKSPACE} after all`,
      }),
    ).toBeVisible();
    await look(dara);

    await admin.reload();
    await openFromMenu(admin, 'People');
    await expect(statusOf(admin, 'Dara Quill')).toHaveText('Pending');
    await expect(statusOf(admin, 'Kofi Mensah-Reid')).toHaveText('Active');
    await expect(admin.getByRole('main')).not.toContainText(/declined/i);
    await look(ada);
  });

  await test.step('the administrator writes and publishes a questionnaire', async () => {
    await openFromMenu(admin, 'Surveys');
    await look(ada);
    await admin.getByRole('link', { name: 'New survey' }).first().click();
    await admin.getByLabel('Title', { exact: true }).fill(SURVEY);
    await admin.getByRole('button', { name: 'Continue to sections' }).click();
    await admin.getByRole('button', { name: 'Add section' }).click();
    await admin.getByLabel('Section name').fill('Collaboration');
    await look(ada);
    await admin.getByRole('button', { name: 'Continue to questions' }).click();
    await admin.getByRole('button', { name: 'Add question' }).click();
    const question = admin.getByRole('region', {
      name: 'Settings for question 1',
    });
    await question.getByLabel('Title', { exact: true }).fill('Listening');
    await question
      .getByLabel('Question text')
      .fill('Listens before deciding.');
    await question.getByLabel('Category').fill('Collaboration');
    // Pictures do not exist here: not offered, not promised for later.
    await expect(question).not.toContainText(/picture|demonstration/i);
    await look(ada);
    await admin.getByRole('button', { name: 'Continue to review' }).click();
    await expect(
      admin.getByRole('region', { name: 'Publishing checks' }),
    ).toContainText('Every item is valid');
    await admin.getByRole('button', { name: 'Publish survey' }).click();
    await dialog(admin).getByRole('button', { name: 'Publish survey' }).click();
    await expect(
      admin.getByRole('heading', { level: 1, name: SURVEY }),
    ).toBeVisible();
    await expect(admin.getByRole('main')).toContainText('Published');
    await look(ada);
  });

  await test.step('a run is set up from the reporting line, with three peers, and started', async () => {
    await createDraftCycle(admin, { name: CYCLE, survey: new RegExp(SURVEY) });
    await addReviewee(admin, REVIEWEE);
    // From the reporting line: herself and her manager.
    await generateAssignments(admin);
    for (const peer of ['Tomasz Vale', 'Kofi Mensah-Reid', 'Mei Tanaka-Wells']) {
      await addAssignment(admin, REVIEWEE, peer, 'Peers');
    }
    await expect(admin.getByText('Showing 5 of 5')).toBeVisible();
    await look(ada);
    await admin
      .getByRole('navigation', { name: 'Cycle sections' })
      .getByRole('link', { name: /^Overview/ })
      .click();
    const template = admin
      .locator('app-report-template-card');
    await expect(template).toContainText(
      'You can change it until the cycle starts',
    );
    await expect(
      template.getByRole('button', { name: 'Change template' }),
    ).toBeVisible();
    await activate(admin);
    // The database fixes the template at the start: the page offers nothing it would refuse.
    await expect(template).toContainText(
      'It was fixed when the cycle started',
    );
    await expect(
      template.getByRole('button', { name: 'Change template' }),
    ).toHaveCount(0);
    await look(ada);
  });

  for (const reviewer of REVIEWERS) {
    await test.step(`${reviewer.persona} answers and submits`, async () => {
      const who = await as(reviewer.persona);
      // A reload carries the session on: the refresh token is the tab's.
      await who.page.goto(platformUrl());
      await openFromMenu(who.page, 'My feedback');
      await look(who);
      await answerAndSubmit(who.page, {
        cycle: CYCLE,
        rating: reviewer.rating,
        comment: reviewer.comment,
      });
      await look(who);
    });
  }

  await test.step('the administrator closes the run and releases the results', async () => {
    await openFromMenu(admin, 'Cycles');
    await admin.getByRole('link', { name: CYCLE }).first().click();
    await admin.getByRole('button', { name: 'Close cycle' }).click();
    await expect(dialog(admin)).toContainText('All assignments are submitted');
    await dialog(admin).getByRole('button', { name: 'Close cycle' }).click();
    await expect(
      admin.getByText('Results are ready, not released'),
    ).toBeVisible();
    await admin.getByRole('button', { name: 'Release results' }).click();
    await dialog(admin).getByRole('button', { name: 'Release results' }).click();
    await expect(admin.getByText('Results are released')).toBeVisible();
    await look(ada);
  });

  await test.step('the reviewee reads the report, in the web view and in Neue', async () => {
    const ines = await as('ines');
    await ines.page.goto(platformUrl());
    await openFromMenu(ines.page, 'My reports');
    await ines.page
      .locator('article')
      .filter({ hasText: CYCLE })
      .getByRole('link', { name: 'Open report' })
      .click();
    const main = ines.page.getByRole('main');
    await expect(
      main.getByRole('heading', { level: 1, name: REVIEWEE }),
    ).toBeVisible();
    const words = await main.innerText();
    expect(words).toContain('5 responses counted');
    // Three peers answered 4, 5 and 4: their average, to one decimal place.
    expect(words).toContain('4.3');
    await look(ines);

    await ines.page
      .getByRole('radiogroup', { name: 'Report view' })
      .getByRole('radio', { name: 'Neue' })
      .click();
    const stage = ines.page.locator('dialog.nv-stage[open]');
    await expect(stage).toBeVisible();
    await expect(stage).toContainText(REVIEWEE);
    expect(ines.page.url()).toContain('view=neue');
    await look(ines);
    await ines.page.keyboard.press('Escape');
    await expect(stage).toBeHidden();
  });

  await test.step('the administrator downloads the results as a CSV file', async () => {
    await openFromMenu(admin, 'Reports');
    await look(ada);
    await admin.getByRole('link', { name: CYCLE }).first().click();
    await admin.getByRole('button', { name: /^Export CSV/ }).first().click();
    await dialog(admin).getByRole('button', { name: 'Export reports' }).click();
    const download = admin.waitForEvent('download');
    await dialog(admin).getByRole('button', { name: 'Download CSV' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/\.csv$/);
    await look(ada);
    await dialog(admin).getByRole('button', { name: 'Close' }).first().click();
  });

  await test.step('a design started from Blank can be published as it is, and the page says where to choose it', async () => {
    await openFromMenu(admin, 'Report templates');
    await admin.getByRole('button', { name: 'New template' }).first().click();
    const open = dialog(admin);
    await open.getByRole('radio', { name: /^Blank/ }).check({ force: true });
    await open.getByLabel('Name', { exact: true }).fill('Plain report');
    await open.getByRole('button', { name: 'Create template' }).click();
    await expect(admin.getByLabel('Name of the template')).toHaveValue(
      'Plain report',
    );
    // The platform shows every comment or publishes nothing: Blank starts with the block that does.
    await expect(
      admin.getByRole('navigation', { name: 'Pages' }).getByRole('listitem'),
    ).toHaveCount(3);
    await admin.getByRole('button', { name: 'Publish' }).click();
    await dialog(admin).getByRole('button', { name: 'Publish version 1' }).click();
    const published = admin
      .getByRole('status')
      .filter({ hasText: 'Version 1 is published' });
    await expect(published).toContainText('Choose it on a draft cycle’s overview');
    await look(ada);
    // The builder fills the screen: back to the workspace's own pages.
    await admin.goto(platformUrl());
    await expect(admin.locator('app-rail')).toContainText(WORKSPACE);
  });

  await test.step('the administrator makes a second workspace and switches between the two', async () => {
    await admin
      .locator('app-rail')
      .getByRole('button', { name: /Super administrator/ })
      .click();
    await admin.getByRole('link', { name: 'All workspaces' }).first().click();
    await expect(
      admin.getByRole('heading', { name: 'Your workspaces' }),
    ).toBeVisible();
    await look(ada);
    await admin.getByRole('link', { name: 'Create a workspace' }).click();
    await admin.getByLabel('Workspace name').fill(SECOND);
    await admin.getByLabel('I agree to the Orbit terms').check();
    await admin.getByRole('button', { name: 'Create workspace' }).click();
    await expect(
      admin.getByRole('heading', { name: 'Set up your first cycle' }),
    ).toBeVisible();
    await expect(admin.locator('app-rail')).toContainText(SECOND);
    // Nothing of the first workspace is in the second.
    await openFromMenu(admin, 'People');
    await expect(admin.getByRole('main')).toContainText('1 person');
    await expect(admin.getByRole('main')).not.toContainText(REVIEWEE);

    await admin.goto(platformUrl('workspaces'));
    await admin.getByRole('button', { name: `Open ${WORKSPACE}` }).click();
    await expect(admin.locator('app-rail')).toContainText(
      WORKSPACE,
    );
    await openFromMenu(admin, 'People');
    await expect(admin.getByRole('main')).toContainText('7 people');
    await look(ada);
  });

  await test.step('a reload keeps the session, and signing out ends it', async () => {
    await admin.reload();
    await expect(
      admin.getByRole('heading', { level: 1, name: 'People' }),
    ).toBeVisible();
    const before = await kept(admin, 'orbit.rt');
    expect(before).not.toBeNull();

    await admin.getByRole('button', { name: 'Sign out' }).first().click();
    await expect(
      admin.getByRole('heading', { name: 'Sign in to Orbit' }),
    ).toBeVisible();
    for (const key of ['orbit.rt', 'orbit.since', 'orbit.ws', 'orbit.mode']) {
      expect(await kept(admin, key), key).toBeNull();
    }
    // The address of a page inside the workspace now leads to sign-in, not to the page.
    await admin.goto(platformUrl('admin/users'));
    await expect(
      admin.getByRole('heading', { name: 'Sign in to Orbit' }),
    ).toBeVisible();
  });

  await test.step('nothing of the demonstration, and no control of a hidden feature, was on any page walked', async () => {
    for (const who of people.values()) {
      expect(who.seen.pages.length, who.name).toBeGreaterThan(0);
      for (const words of who.seen.pages) {
        expect(words, who.name).not.toMatch(NEVER_SHOWN);
      }
      expectClean(who);
      await who.context.close();
    }
  });
});
