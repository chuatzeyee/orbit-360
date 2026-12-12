import { readFileSync } from 'node:fs';
import type { Browser, Page } from '@playwright/test';
import {
  answerAndSubmit,
  continuePastNotice,
  formOf,
} from '../support/answering';
import {
  activate,
  addAssignment,
  addReviewee,
  createDraftCycle,
  generateAssignments,
} from '../support/cycle';
import { localSql } from '../support/platform-site';
import {
  RUN,
  addressOf,
  arrive,
  dialog,
  expect,
  expectClean,
  kept,
  look,
  openFromMenu,
  orgUrl,
  persona,
  platformUrl,
  register,
  shot,
  rest,
  signIn,
  signInAt,
    test,
  type Persona,
} from '../support/platform';

/** Organisation A, where the run happens, with the word of its address. */
const WORKSPACE = `Saltmarsh Lane ${RUN}`;
const SLUG = `saltmarsh-${RUN}`;
/** A second organisation of the same account. */
const SECOND = `Saltmarsh Pilot ${RUN}`;
const SECOND_SLUG = `saltmarsh-pilot-${RUN}`;
/** Organisation B, registered by somebody else altogether. */
const OTHER = `Thistle Quay ${RUN}`;
const OTHER_SLUG = `thistle-${RUN}`;
const OTHER_PEOPLE = ['Bela Marsh', 'Ravi Stone'] as const;
const SURVEY = 'Working together';
const CYCLE = 'Winter feedback round';
const REVIEWEE = 'Ines Okafor';
/** Who answers for personal data in organisation A, as its super administrator names them after registering. */
const OFFICER = {
  name: 'Odile Farrant',
  email: addressOf('officer'),
  phone: '6000 0000',
} as const;
/** What the reviewee asks of the organisation, and what she is told. */
const ASKED = 'A copy of what is held about me';
const ANSWERED = 'Sent by e-mail today';

/** The people the super administrator adds, by the persona that will sign in as each: the first five from one pasted list, the last alone. */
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
  {
    persona: 'tomasz',
    rating: 4,
    // Fifteen words with an example in them: the check of the wording has nothing to say.
    comment:
      'Hears everyone out before deciding, for example when the plans changed at very short notice.',
  },
  { persona: 'kofi', rating: 5, comment: 'A peer says, generous.' },
  { persona: 'mei', rating: 4, comment: 'A peer says, thoughtful.' },
] as const;

/**
 * What no page may show: anything of a demonstration or of an organisation
 * that was never registered, and the controls of features the platform has
 * no counterpart for (passwords, questionnaire pictures, spreadsheet files,
 * several reviewees in one form).
 */
const NEVER_SHOWN =
  /demonstration|invented|Larkfield|Choose a person|Reset password|Unlock|Temporary password|Add picture|XLSX|Give feedback to several/i;

/** One value of one row of the local database, read as its owner. */
const held = <T,>(text: string): T =>
  (localSql(text)[0] as { v: T } | undefined)?.v as T;

/** The quoted form of a value inside a statement the journey writes itself. */
const quoted = (value: string): string => `'${value.replace(/'/g, "''")}'`;

/** One person a line, as a spreadsheet pastes them: name, address, role, manager's address. */
const listOf = (people: readonly (typeof PEOPLE)[number][]): string =>
  people
    .map((person) =>
      [
        person.name,
        addressOf(person.persona),
        person.role,
        person.manager ? addressOf('helena') : '',
      ].join('\t'),
    )
    .join('\n');

/** The organisation's name is the one in the header and in the title of the page. */
async function expectNamed(page: Page, name: string): Promise<void> {
  await expect(
    page.locator('app-brand').filter({ visible: true }).first(),
  ).toContainText(name);
  await expect(page).toHaveTitle(new RegExp(name));
}

/** A request one browser made of the Data API, kept to be asked again by somebody else. */
interface Asked {
  readonly url: string;
  readonly method: string;
  readonly body: string | null;
  readonly headers: Record<string, string>;
}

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
  // People sign in with Google: nobody is asked to invent a username.
  await expect(page.getByLabel('Username', { exact: true })).toHaveCount(0);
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

test('two organisations, each at its own address: one runs a review from registration to the report, and the other cannot reach it', async ({
  browser,
  request,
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
  const bruno = await as('bruno');
  const other = bruno.page;
  // What each browser asked of the Data API: the first's requests are asked again as the second, further down.
  const askedByAda: Asked[] = [];
  let brunoToken = '';
  ada.context.on('request', (each) => {
    if (each.url().startsWith(rest())) {
      askedByAda.push({
        url: each.url(),
        method: each.method(),
        body: each.postData(),
        headers: each.headers(),
      });
    }
  });
  bruno.context.on('request', (each) => {
    const bearer = each.headers()['authorization'];
    if (each.url().startsWith(rest()) && bearer) {
      brunoToken = bearer;
    }
  });
  /** Addresses inside organisation A noted along the way, for the other organisation's administrator to try. */
  const insideA: string[] = ['', 'admin/users', 'admin/cycles', 'reports'];
  const pathInA = (page: Page): string =>
    page.url().slice(orgUrl(SLUG).length);

  await test.step('somebody registers organisation B from the front door and adds a manager and a member of staff from a list', async () => {
    await other.goto(platformUrl());
    await other.getByRole('button', { name: 'Register an organisation' }).first().click();
    await register(other, { name: OTHER, slug: OTHER_SLUG });
    await expectNamed(other, OTHER);
    await other.getByRole('link', { name: 'Add several' }).click();
    await other
      .getByRole('textbox')
      .first()
      .fill(
        `${OTHER_PEOPLE[0]}\t${addressOf('bela')}\tManager\n` +
          `${OTHER_PEOPLE[1]}\t${addressOf('ravi')}\t\t${addressOf('bela')}\n`,
      );
    await other.getByRole('button', { name: 'Add 2 people' }).click();
    await expect(other.getByRole('main')).toContainText('2 people added');
    await look(bruno);
  });

  await test.step('a new account signs in, lands on welcome and registers organisation A at an address it chooses', async () => {
    await signIn(ada);
    await expect(
      admin.getByRole('heading', { name: 'Welcome to Orbit' }),
    ).toBeVisible();
    await expect(admin.getByRole('main')).toContainText(
      `No organisation has added ${ada.address} yet`,
    );
    await expect(admin).toHaveURL(/\/welcome$/);
    // The code is spent and gone from the address; the secret is spent too.
    expect(await kept(admin, 'orbit.pkce')).toBeNull();
    expect(await kept(admin, 'orbit.rt')).not.toBeNull();
    expect(await kept(admin, 'orbit.mode')).toBe('platform');
    await look(ada);

    await admin.getByRole('link', { name: 'Register an organisation' }).click();
    // An address that is somebody else's is refused before anything is sent.
    await admin.getByLabel('Organisation name').fill(WORKSPACE);
    await admin.getByLabel('Address').fill(OTHER_SLUG);
    await expect(admin.getByRole('main')).toContainText(
      'Another organisation has this address',
    );
    await look(ada);
    await shot(admin, 'register-address-taken');
    await admin.getByLabel('Address').fill(SLUG);
    await expect(admin.getByRole('main')).toContainText('This address is free');
    await shot(admin, 'register-address-free');
    await register(admin, { name: WORKSPACE, slug: SLUG });
    await expectNamed(admin, WORKSPACE);
    await expect(admin.getByRole('main')).toContainText('1 person');
    await look(ada);
  });

  await test.step('the declaration is kept with its time and account, and the super administrator names the officer and keeps closed cycles for six months', async () => {
    // What was ticked at registration is a row of the database: the versions accepted, by whom, when.
    const accepted = held<{
      inSingapore: boolean;
      terms: string;
      dpa: string;
      at: string | null;
      by: string | null;
    }>(
      `select jsonb_build_object('inSingapore', d.declared_singapore, 'terms', d.terms_version,
         'dpa', d.dpa_version, 'at', d.accepted_at, 'by', p.email) as v
       from app.workspace_data_protection d
       join app.workspaces w on w.id = d.workspace_id
       left join app.people p on p.id = d.accepted_by
       where w.slug = ${quoted(SLUG)}`,
    );
    expect(accepted).toMatchObject({
      inSingapore: true,
      terms: 'sg-3',
      dpa: 'sg-3',
      by: ada.address,
    });
    expect(accepted.at).not.toBeNull();

    await openFromMenu(admin, 'Organisation settings');
    const card = admin.locator('app-data-protection-settings');
    // As given at registration, until changed.
    await expect(card.getByLabel('Data protection officer')).toHaveValue(
      'Data Protection Officer',
    );
    await expect(card.getByLabel('Keep closed cycles for')).toHaveValue('24');
    await card.getByLabel('Data protection officer').fill(OFFICER.name);
    await card.getByLabel('Officer e-mail').fill('not an address');
    await card.getByRole('button', { name: 'Save data protection' }).click();
    await expect(card).toContainText('Enter an e-mail address');
    await card.getByLabel('Officer e-mail').fill(OFFICER.email);
    await card.getByLabel('Officer telephone').fill(OFFICER.phone);
    await card.getByLabel('Keep closed cycles for').selectOption({ label: '6 months' });
    await card.getByRole('button', { name: 'Save data protection' }).click();
    await expect(card.getByRole('status')).toContainText('Saved');
    await card.scrollIntoViewIfNeeded();
    await shot(admin, 'sg-settings-officer');
    await look(ada);
    // It is the database's, not the tab's.
    await admin.reload();
    await expect(card.getByLabel('Data protection officer')).toHaveValue(OFFICER.name);
    await expect(card.getByLabel('Keep closed cycles for')).toHaveValue('6');

    await admin
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Data protection' })
      .click();
    const facts = admin.getByTestId('facts');
    for (const words of [OFFICER.name, OFFICER.email, OFFICER.phone, '6 months', 'Singapore']) {
      await expect(facts).toContainText(words);
    }
    // The agreement in force was accepted at registration: nothing more is asked.
    await expect(admin.getByTestId('agreement')).toHaveCount(0);
    await shot(admin, 'sg-data-protection-admin');
    await look(ada);
    await openFromMenu(admin, 'People');
    await expect(
      admin.getByRole('heading', { level: 1, name: 'People' }),
    ).toBeVisible();
  });

  await test.step('the super administrator adds a manager and four staff from one pasted list, and a sixth person alone', async () => {
    const listed = PEOPLE.filter((each) => each.persona !== 'dara');
    await admin.getByRole('link', { name: 'Add several' }).click();
    await expect(
      admin.getByRole('heading', { level: 1, name: 'Add several people' }),
    ).toBeVisible();
    await admin.getByRole('textbox').first().fill(listOf(listed));
    await look(ada);
    await admin.getByRole('button', { name: 'Add 5 people' }).click();
    await expect(admin.getByRole('main')).toContainText('5 people added');
    // Orbit sends nothing: each person's link is the organisation's own address.
    await expect(
      admin.getByRole('button', {
        name: `Copy the sign-in link for ${REVIEWEE}`,
      }),
    ).toBeVisible();
    await ada.context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await admin
      .getByRole('button', { name: `Copy the sign-in link for ${REVIEWEE}` })
      .click();
    const line = await admin.evaluate(() => navigator.clipboard.readText());
    expect(line).toContain(orgUrl(SLUG));
    expect(line).toContain(addressOf('ines'));
    await look(ada);
    await addPerson(admin, PEOPLE[PEOPLE.length - 1]);
    // Orbit sends nothing: the administrator is handed the link to pass on.
    await expect(
      admin.getByRole('button', { name: 'Copy sign-in link' }),
    ).toBeVisible();
    await openFromMenu(admin, 'People');
    for (const person of PEOPLE) {
      await expect(statusOf(admin, person.name)).toHaveText('Pending');
    }
    await look(ada);
  });

  await test.step('five sign in at the organisation’s address with the address they were added by, accept, and land in it', async () => {
    for (const person of PEOPLE.filter((each) => each.persona !== 'dara')) {
      const who = await as(person.persona);
      await signInAt(who, SLUG);
      // Nothing is joined until the person says so: the invitation is the account's own page.
      await arrive(who.page);
      await expect(
        who.page.getByRole('heading', { name: 'Invitations' }),
      ).toBeVisible();
      const main = who.page.getByRole('main');
      await expect(main).toContainText(`Signed in as ${who.address}`);
      await expect(main).toContainText(WORKSPACE);
      await expect(main).toContainText(`As ${person.role}`);
      await expect(main).toContainText(`Added by ${ada.address}`);
      await look(who);
      await who.page
        .getByRole('button', { name: `Accept the invitation to ${WORKSPACE}` })
        .click();
      // The address is said once more before anything is joined.
      await expect(who.page.locator('[data-confirm]')).toContainText(orgUrl(SLUG).replace(/^https?:\/\//, ''));
      await who.page.getByRole('button', { name: 'Join', exact: true }).click();
      // The only invitation: the organisation opens at once, at its own address.
      await who.page.waitForURL((url) => url.href.startsWith(orgUrl(SLUG)));
      await arrive(who.page);
      await expect(who.page.locator('app-rail')).toContainText(
        person.name,
      );
      await expectNamed(who.page, WORKSPACE);
      await look(who);
    }
  });

  await test.step('one declines, and the organisation sees that person as pending and nothing more', async () => {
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
        name: new RegExp(`^Accept the invitation to ${WORKSPACE} at .+ after all$`),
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
    // A second rating, and one question answered in words.
    await admin.getByRole('button', { name: 'Add question' }).click();
    const second = admin.getByRole('region', {
      name: 'Settings for question 2',
    });
    await second.getByLabel('Title', { exact: true }).fill('Follow through');
    await second.getByLabel('Question text').fill('Does what was agreed.');
    await second.getByLabel('Category').fill('Collaboration');
    await admin.getByRole('button', { name: 'Add question' }).click();
    const written = admin.getByRole('region', {
      name: 'Settings for question 3',
    });
    await written.getByLabel('Type').selectOption({ label: 'Text' });
    await written.getByLabel('Title', { exact: true }).fill('Keep doing');
    await written
      .getByLabel('Question text')
      .fill('What should this colleague keep doing?');
    await written.getByLabel('Category').fill('Collaboration');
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
    for (const peer of ['Tomasz Vale', 'Kofi Mensah-Reid']) {
      await addAssignment(admin, REVIEWEE, peer, 'Peers');
    }
    await expect(admin.getByText('Showing 4 of 4')).toBeVisible();
    const sections = admin.getByRole('navigation', { name: 'Cycle sections' });
    const assist = admin.getByRole('region', { name: 'Assist' });
    const findings = assist.getByTestId('setup-findings');

    // Before anybody is asked: two peers cannot reach a minimum of three. Readiness says
    // so, with its tick, and the setup check beside it does not say it a second time.
    await sections.getByRole('link', { name: /^Overview/ }).click();
    await expect(assist.getByTestId('purpose')).toContainText('Development');
    await expect(
      admin.getByText(`${REVIEWEE}'s peers: 2 assigned, 3 needed`),
    ).toBeVisible();
    await assist.getByRole('button', { name: 'Check' }).click();
    await expect(findings).toBeVisible();
    await expect(findings).not.toContainText('minimum 3');
    await assist.scrollIntoViewIfNeeded();
    await shot(admin, 'sg-setup-check-short');
    await look(ada);

    await sections.getByRole('link', { name: /^Assignments/ }).click();
    await addAssignment(admin, REVIEWEE, 'Mei Tanaka-Wells', 'Peers');
    await expect(admin.getByText('Showing 5 of 5')).toBeVisible();
    insideA.push(pathInA(admin));
    await look(ada);
    await sections.getByRole('link', { name: /^Overview/ }).click();
    await assist.getByRole('button', { name: 'Check' }).click();
    // Three of three: it can be shown, and only if every one of them answers.
    await expect(findings).toContainText(
      `Peers of ${REVIEWEE}: 3 asked, all must answer`,
    );
    await expect(findings).not.toContainText('minimum 3');
    await look(ada);

    // An invitation to copy into the administrator's own e-mail: Orbit sends none.
    await assist.getByRole('button', { name: 'Messages' }).click();
    const toReviewers = assist
      .getByTestId('messages')
      .getByRole('listitem')
      .filter({ hasText: 'To reviewers' });
    await toReviewers.getByRole('button', { name: 'Copy' }).click();
    await expect(toReviewers.getByRole('button', { name: 'Copied' })).toBeVisible();
    const invitation = await admin.evaluate(() => navigator.clipboard.readText());
    for (const words of [CYCLE, WORKSPACE, orgUrl(SLUG), OFFICER.name, OFFICER.email]) {
      expect(invitation).toContain(words);
    }
    // It is written to nobody: no name or address of a person asked is in it.
    for (const person of PEOPLE) {
      expect(invitation).not.toContain(person.name);
      expect(invitation).not.toContain(addressOf(person.persona));
    }
    expect(invitation).not.toMatch(/[–—·]/);
    await toReviewers.locator('summary').click();
    await assist.scrollIntoViewIfNeeded();
    await shot(admin, 'sg-setup-check-messages');
    await look(ada);
    await assist.getByRole('button', { name: 'Messages' }).click();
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
      await who.page.goto(orgUrl(SLUG));
      // The reviewee is told of the cycle the moment she opens Orbit, wherever she lands:
      // feedback about her is collected from the day it starts. A reviewer who is no
      // reviewee meets the notice on the form.
      const isReviewee = reviewer.persona === 'ines';
      const onArrival =
        isReviewee &&
        (await continuePastNotice(who.page, [WORKSPACE, '6 months', OFFICER.name, OFFICER.email]));
      await openFromMenu(who.page, 'My feedback');
      await look(who);
      const first = reviewer.persona === REVIEWERS[0].persona;
      const checked = reviewer.persona === 'tomasz';
      if (checked) {
        // The form opened, to picture the notice that stands over it and to try to get round it.
        await formOf(who.page, CYCLE).getByRole('link').click();
        const notice = who.page.getByRole('dialog', { name: 'Notice' });
        await expect(notice).toBeVisible();
        await look(who);
        // Pictured once it has finished arriving, as the window shows it: a dialog stands over the window, not the page.
        const shots = process.env['ORBIT_SHOTS'];
        if (shots) {
          await who.page.waitForTimeout(2_000);
          await who.page.screenshot({ path: `${shots}/sg-notice-window.png` });
          await shot(who.page, 'sg-notice');
        }
        // Two ways on. Back records nothing and leaves the form: the notice stands there again next time.
        await expect(notice.getByRole('button', { name: 'Continue' })).toBeVisible();
        await notice.getByRole('button', { name: 'Back' }).click();
        await expect(notice).toBeHidden();
        await expect(formOf(who.page, CYCLE)).toBeVisible();
        expect(
          held<number>(
            `select count(*)::int as v from app.assignments a join app.people p on p.id = a.rater_id
             join app.workspaces w on w.id = a.workspace_id
             where w.slug = ${quoted(SLUG)} and p.display_name = ${quoted('Tomasz Vale')} and a.notice_seen_at is not null`,
          ),
          'leaving by Back recorded nothing',
        ).toBe(0);
      }
      const met = await answerAndSubmit(who.page, {
        cycle: CYCLE,
        rating: reviewer.rating,
        comment: reviewer.comment,
        // What it is for, who reads it, how long it is kept and whom to ask.
        noticeHolds: [WORKSPACE, '6 months', OFFICER.name, OFFICER.email],
        ...(checked
          ? {
              // A peer who signs the comment and says little: told so, in two label lines, and stopped by neither.
              draft: {
                comment: 'Tomasz here. Good job',
                notes: ['Your name or role is in this', 'General, say when or how'],
              },
            }
          : {}),
      });
      // Everybody meets the notice once, before the first answer is kept: the reviewee on arrival, the others on the form.
      expect(met.notice !== onArrival, `${reviewer.persona} met the notice once`).toBe(true);
      expect(onArrival, `${reviewer.persona} on arrival`).toBe(isReviewee);
      // The check is advice: a brief comment is noted and submitted all the same.
      expect(met.notes, reviewer.persona).toEqual(
        checked ? [] : ['Brief, an example helps'],
      );
      if (first) {
        // Seen once: the server keeps when, and nothing of what was read.
        expect(
          held<number>(
            `select count(*)::int as v from app.assignments a
             join app.cycles c on c.id = a.cycle_id
             join app.workspaces w on w.id = c.workspace_id
             where w.slug = ${quoted(SLUG)} and a.notice_seen_at is not null`,
          ),
        ).toBe(1);
      }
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
    // A closed cycle says the day it will be deleted: six months on, as the organisation set.
    const deleteOn = held<string>(
      `select to_char((c.closed_at + interval '6 months') at time zone 'UTC', 'YYYY') as v
       from app.cycles c join app.workspaces w on w.id = c.workspace_id
       where w.slug = ${quoted(SLUG)} and c.name = ${quoted(CYCLE)}`,
    );
    await expect(
      admin.getByRole('region', { name: 'Assist' }).getByTestId('delete-on'),
    ).toContainText(deleteOn);
    await admin.getByRole('region', { name: 'Assist' }).scrollIntoViewIfNeeded();
    await shot(admin, 'sg-cycle-deleted-on');
    await look(ada);
  });

  await test.step('the reviewee reads the summary, then the whole report', async () => {
    const ines = await as('ines');
    await ines.page.goto(orgUrl(SLUG));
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
    expect(words).toContain('5 responses');
    // Three peers answered 4, 5 and 4: their average, to one decimal place.
    expect(words).toContain('4.3');
    await shot(ines.page, 'report-in-a');
    insideA.push(pathInA(ines.page));
    await look(ines);

    await main.getByRole('button', { name: 'View Report' }).first().click();
    const stage = ines.page.locator('dialog.nv-stage[open]');
    await expect(stage).toBeVisible();
    await expect(stage).toContainText(REVIEWEE);
    expect(ines.page.url()).toContain('view=report');
    await look(ines);
    await ines.page.keyboard.press('Escape');
    await expect(stage).toBeHidden();
  });

  await test.step('the reviewee takes the guided reading of her own report and copies a plan, and nothing of it is sent or kept', async () => {
    const ines = await as('ines');
    const page = ines.page;
    const main = page.getByRole('main');
    // She met the cycle's notice when she answered: it is not put to her again.
    await expect(page.getByRole('dialog', { name: 'Notice' })).toHaveCount(0);
    await page.waitForLoadState('networkidle');
    const asked = ines.seen.requests.length;

    await main.getByRole('button', { name: 'Guide' }).click();
    const guide = page.getByRole('region', { name: 'Guide' });
    const step = (name: string) => guide.getByRole('tab', { name, exact: true });
    await expect(step('Strengths')).toHaveAttribute('aria-selected', 'true');
    // What stands out is the report's own: its questions, by their titles, and the figure it already shows.
    const panel = guide.getByRole('tabpanel');
    await expect(panel).toContainText('Listening');
    await expect(panel).toContainText('4.3');
    // Two questions rated alike: one stands for the highest, and neither is called the lowest.
    await expect(panel.getByText('Listening')).toHaveCount(1);
    await expect(panel).not.toContainText('Lowest');
    await expect(panel).not.toContainText('Follow through');
    await look(ines);
    await guide.scrollIntoViewIfNeeded();
    await shot(page, 'sg-guide-strengths');
    for (const name of ['Gaps', 'Spread', 'Comments']) {
      await step(name).click();
      await expect(step(name)).toHaveAttribute('aria-selected', 'true');
      const words = await guide.getByRole('tabpanel').innerText();
      // It never guesses a writer and never repeats a comment: no reviewer's name, no reviewer's words.
      for (const reviewer of PEOPLE.filter((each) => each.name !== REVIEWEE)) {
        expect(words, name).not.toContain(reviewer.name);
      }
      if (name === 'Comments') {
        // The comments the report released, under their question, word for word: none reworded, none added.
        expect(words).toContain('Keep doing');
        const shown = await guide.getByRole('tabpanel').locator('.quotes li').allInnerTexts();
        expect(shown.length).toBeGreaterThan(0);
        for (const comment of shown) {
          expect(REVIEWERS.map((each) => each.comment), comment).toContain(comment);
        }
      } else {
        for (const reviewer of REVIEWERS) {
          expect(words, name).not.toContain(reviewer.comment);
        }
      }
      await look(ines);
      await shot(page, `sg-guide-${name.toLowerCase()}`);
    }

    await step('Plan').click();
    const copy = guide.getByRole('button', { name: 'Copy' });
    // Nothing to copy until something is written.
    await expect(copy).toBeDisabled();
    const goal = 'Ask for one piece of feedback after each handover';
    const question = 'Which of my handovers went best this quarter';
    await guide.getByLabel('Goal 1').fill(goal);
    await guide.getByLabel('Question 1').fill(question);
    await ines.context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await copy.click();
    await expect(guide.getByRole('button', { name: 'Copied' })).toBeVisible();
    const plan = await page.evaluate(() => navigator.clipboard.readText());
    expect(plan).toContain(`My plan, ${CYCLE}`);
    expect(plan).toContain(`1. ${goal}`);
    expect(plan).toContain(`1. ${question}`);
    await look(ines);
    await shot(page, 'sg-guide-plan');

    // The whole reading asked the network for nothing: it is worked out from the report already on the page.
    expect(
      ines.seen.requests
        .slice(asked)
        .filter((url) => !url.startsWith(platformUrl())),
    ).toEqual([]);
    // And the plan is the tab's memory alone: not in its storage, and gone when the page is opened again.
    const stored = await page.evaluate(() =>
      JSON.stringify([{ ...sessionStorage }, { ...localStorage }]),
    );
    expect(stored).not.toContain(goal);
    await page.reload();
    await main.getByRole('button', { name: 'Guide' }).click();
    await step('Plan').click();
    await expect(guide.getByLabel('Goal 1')).toHaveValue('');
    await guide.getByRole('button', { name: 'Close' }).click();
    await expect(guide).toHaveCount(0);
  });

  await test.step('the reviewee reads who the officer is, downloads what is held about her and asks for access, and the administrator sees the request', async () => {
    const ines = await as('ines');
    const page = ines.page;
    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Data protection' })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Data protection' }),
    ).toBeVisible();
    const facts = page.getByTestId('facts');
    for (const words of [OFFICER.name, OFFICER.email, '6 months', 'Singapore']) {
      await expect(facts).toContainText(words);
    }
    // A member is shown her own requests, and nobody else's.
    await expect(page.getByRole('heading', { name: 'Requests', exact: true })).toHaveCount(0);

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download my data' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('my-data.json');
    const mine = readFileSync(await file.path(), 'utf8');
    const data = JSON.parse(mine) as {
      person: { displayName: string; email: string };
      answers: { ratee: { displayName: string } }[];
      reports: unknown[];
    };
    expect(data.person).toMatchObject({ displayName: REVIEWEE, email: ines.address });
    expect(data.answers.map((each) => each.ratee.displayName)).toEqual([REVIEWEE]);
    expect(data.reports).toHaveLength(1);
    // Her own data: the peers who answered about her, and their addresses, are not in it.
    for (const peer of ['tomasz', 'kofi', 'mei'] as const) {
      const person = PEOPLE.find((each) => each.persona === peer);
      expect(mine).not.toContain(person?.name);
      expect(mine).not.toContain(addressOf(peer));
    }

    await page.getByRole('button', { name: 'Ask for access' }).click();
    await page.getByLabel('Access').fill(ASKED);
    await shot(page, 'sg-request-asking');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByTestId('my-requests')).toContainText(/Open, due /);
    await expect(page.getByTestId('my-requests')).toContainText(ASKED);
    await look(ines);
    await shot(page, 'sg-request-recorded');
    // It is recorded with the day an answer is due: thirty days on.
    expect(
      held<{ kind: string; status: string; days: number }>(
        `select jsonb_build_object('kind', q.kind, 'status', q.status, 'days', q.due_on - app.today()) as v
         from app.data_requests q join app.workspaces w on w.id = q.workspace_id
         where w.slug = ${quoted(SLUG)}`,
      ),
    ).toEqual({ kind: 'ACCESS', status: 'OPEN', days: 30 });

    await openFromMenu(admin, 'Dashboard');
    const pill = admin.getByTestId('open-requests');
    await expect(pill).toHaveText('Requests 1');
    await shot(admin, 'sg-dashboard-requests');
    await pill.click();
    const request = admin
      .getByTestId('all-requests')
      .getByRole('listitem')
      .filter({ hasText: ASKED });
    await expect(request).toContainText(`${REVIEWEE}, Access`);
    await expect(request).toContainText(/Open, due /);
    await look(ada);
    await shot(admin, 'sg-requests-admin');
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
    await expect(published).toBeVisible();
    await look(ada);
    // The builder fills the screen: back to the organisation's own pages.
    await admin.goto(orgUrl(SLUG));
    await expectNamed(admin, WORKSPACE);
  });

  await test.step('each super administrator, at their own address, sees their own organisation’s name and people and nothing of the other', async () => {
    await admin.goto(orgUrl(SLUG, 'admin/users'));
    const mine = admin.getByRole('main');
    await expect(mine).toContainText('7 people');
    for (const person of PEOPLE) {
      await expect(mine).toContainText(person.name);
    }
    await expectNamed(admin, WORKSPACE);
    for (const theirs of [OTHER, ...OTHER_PEOPLE]) {
      await expect(admin.locator('body')).not.toContainText(theirs);
    }
    await look(ada);

    await other.goto(orgUrl(OTHER_SLUG, 'admin/users'));
    const main = other.getByRole('main');
    await expect(main).toContainText('3 people');
    for (const name of OTHER_PEOPLE) {
      await expect(main).toContainText(name);
    }
    await expectNamed(other, OTHER);
    for (const theirs of [WORKSPACE, ...PEOPLE.map((each) => each.name)]) {
      await expect(other.locator('body')).not.toContainText(theirs);
    }
    await shot(admin, 'organisation-a-people');
    await shot(other, 'organisation-b-people');
    await look(bruno);
  });

  await test.step('the super administrator of B cannot reach A: not by its address, not by the address of anything in it, not by naming it from B, not by asking the Data API', async () => {
    const ofA = new RegExp(
      [WORKSPACE, CYCLE, SURVEY, ...PEOPLE.map((each) => each.name)].join('|'),
    );
    const refusal = other.getByRole('heading', {
      name: 'You are not in an organisation at this address',
    });
    expect(insideA.length).toBeGreaterThanOrEqual(6);
    // Every address of A that was walked: the one refusal, and nothing of A on it.
    for (const path of insideA) {
      await other.goto(orgUrl(SLUG, path));
      await arrive(other);
      await expect(refusal, path).toBeVisible();
      await expect(other.locator('body'), path).not.toContainText(ofA);
      await expect(other).not.toHaveTitle(ofA);
      await look(bruno);
    }
    // A tab that says it is in A, as only tampering could make it say: the database is not asked to believe it.
    const adasChoice = await kept(admin, 'orbit.ws');
    expect(adasChoice).toContain(SLUG);
    for (const path of ['admin/users', insideA[insideA.length - 1]]) {
      await other.evaluate(
        (choice) => sessionStorage.setItem('orbit.ws', choice),
        adasChoice ?? '',
      );
      await other.goto(orgUrl(SLUG, path));
      // The organisation does not know the account: the same refusal, and the false note is dropped.
      await expect(refusal, `planted, ${path}`).toBeVisible();
      await expect(other.locator('body'), `planted, ${path}`).not.toContainText(ofA);
      expect(await kept(other, 'orbit.ws')).toBeNull();
      await look(bruno);
    }

    // The same things named from inside B: the paths of A's cycle and report under B's address.
    for (const path of insideA.slice(4)) {
      await other.goto(orgUrl(OTHER_SLUG, path));
      await arrive(other);
      await other.waitForLoadState('networkidle');
      await expect(other.locator('body'), path).not.toContainText(ofA);
      await look(bruno);
    }
    // The account's own list names B alone.
    await other.goto(platformUrl('organisations'));
    await arrive(other);
    await expect(other.getByRole('list', { name: 'Organisations' })).toContainText(OTHER);
    await expect(other.locator('body')).not.toContainText(ofA);

    // Everything A's administrator's browser asked of the Data API about A, asked again as B's: all refused.
    const workspaceId = (JSON.parse(adasChoice ?? '{}') as { id: string }).id;
    const aboutA = [
      ...new Map(
        askedByAda
          .filter((each) => `${each.url} ${each.body}`.includes(workspaceId))
          .map((each) => [`${each.method} ${each.url} ${each.body}`, each]),
      ).values(),
    ];
    expect(aboutA.length).toBeGreaterThan(20);
    expect(brunoToken).not.toBe('');
    const let_through: string[] = [];
    for (const each of aboutA) {
      const answer = await request.fetch(each.url, {
        method: each.method,
        headers: { ...each.headers, authorization: brunoToken },
        data: each.body ?? undefined,
      });
      if (answer.status() < 400) {
        let_through.push(`${each.method} ${each.url} ${answer.status()}`);
      }
    }
    expect(let_through, `of ${aboutA.length} requests`).toEqual([]);
    // And the token was a good one: the same account is answered about its own organisation.
    const own = await request.post(`${rest()}/rpc/session`, {
      headers: { authorization: brunoToken, 'content-type': 'application/json' },
      data: {},
    });
    expect(own.status()).toBe(200);
    expect(JSON.stringify(await own.json())).toContain(OTHER_SLUG);
    expect(JSON.stringify(await own.json())).not.toContain(SLUG);
  });

  await test.step('the same account registers a second organisation, and has the two open in two tabs at once', async () => {
    await admin
      .locator('app-rail')
      .getByRole('button', { name: /Super administrator/ })
      .click();
    await admin.getByRole('link', { name: 'Your organisations' }).first().click();
    await arrive(admin);
    await expect(
      admin.getByRole('heading', { name: 'Your organisations' }),
    ).toBeVisible();
    await expect(
      admin.getByRole('list', { name: 'Organisations' }),
    ).toContainText(orgUrl(SLUG).replace(/^https?:\/\//, ""));
    await look(ada);
    await admin.getByRole('link', { name: 'Register an organisation' }).click();
    await register(admin, { name: SECOND, slug: SECOND_SLUG });
    await expectNamed(admin, SECOND);
    // Nothing of the first organisation is in the second.
    await expect(admin.getByRole('main')).toContainText('1 person');
    await expect(admin.getByRole('main')).not.toContainText(REVIEWEE);
    await look(ada);

    // A second tab of the same browser, at the first organisation's address: a tab keeps its own session.
    const tab = await ada.context.newPage();
    await tab.goto(orgUrl(SLUG, 'admin/users'));
    await arrive(tab);
    await expect(tab).toHaveURL(orgUrl(SLUG, 'admin/users'));
    await expectNamed(tab, WORKSPACE);
    await expect(tab.getByRole('main')).toContainText('7 people');
    // The first tab is still in the second organisation, after a reload too.
    await admin.reload();
    await expectNamed(admin, SECOND);
    await expect(admin.getByRole('main')).toContainText('1 person');
    await tab.close();

    await admin.goto(platformUrl('organisations'));
    await arrive(admin);
    await admin.getByRole('button', { name: `Open ${WORKSPACE}` }).click();
    await arrive(admin);
    await expectNamed(admin, WORKSPACE);
    await openFromMenu(admin, 'People');
    await expect(admin.getByRole('main')).toContainText('7 people');
    await look(ada);
  });

  await test.step('the closed cycle passes the organisation’s six months: it is kept while the request stands, and deleted by the rule once the request is answered', async () => {
    const cycleId = held<string>(
      `select c.id::text as v from app.cycles c join app.workspaces w on w.id = c.workspace_id
       where w.slug = ${quoted(SLUG)} and c.name = ${quoted(CYCLE)}`,
    );
    const cycles = (): number =>
      held<number>(`select count(*)::int as v from app.cycles where id = ${quoted(cycleId)}`);
    const ofTheCycle = (): number =>
      held<number>(
        `select ((select count(*) from app.assignments where cycle_id = ${quoted(cycleId)})
               + (select count(*) from app.cycle_ratees where cycle_id = ${quoted(cycleId)})
               + (select count(*) from app.result_cells where cycle_id = ${quoted(cycleId)}))::int as v`,
      );
    /** The clock moved, as the owner of the local database: the cycle closed seven months ago, and a sweep is due. */
    const sweepIsDue = (): void => {
      localSql(
        `update app.cycles set closed_at = now() - interval '7 months' where id = ${quoted(cycleId)}`,
      );
      localSql('update app.platform_settings set retention_swept_at = null');
    };
    const swept = (): boolean =>
      held<boolean>('select retention_swept_at is not null as v from app.platform_settings');
    expect(ofTheCycle()).toBeGreaterThan(5);

    // Nothing is scheduled: the next person to open the dashboard sets the sweep off.
    sweepIsDue();
    await openFromMenu(admin, 'Dashboard');
    await admin.reload();
    await expect.poll(swept).toBe(true);
    // A member's request stands: nothing of the organisation is deleted under it.
    expect(cycles()).toBe(1);
    await openFromMenu(admin, 'Cycles');
    await expect(admin.getByRole('link', { name: CYCLE }).first()).toBeVisible();

    // The administrator answers the request.
    await openFromMenu(admin, 'Dashboard');
    await admin.getByTestId('open-requests').click();
    const request = admin
      .getByTestId('all-requests')
      .getByRole('listitem')
      .filter({ hasText: ASKED });
    await request.getByLabel('Note').fill(ANSWERED);
    await request.getByRole('button', { name: 'Answered' }).click();
    await expect(request).toContainText('Answered');
    await expect(request).toContainText(ANSWERED);
    await look(ada);
    await shot(admin, 'sg-request-answered');

    sweepIsDue();
    await openFromMenu(admin, 'Dashboard');
    await admin.reload();
    await expect.poll(cycles).toBe(0);
    // With everything of it: who was asked, who was reviewed, what was worked out.
    expect(ofTheCycle()).toBe(0);
    expect(
      held<{ action: string; label: string; months: number }>(
        `select jsonb_build_object('action', l.action, 'label', l.entity_label,
           'months', (l.facts ->> 'retentionMonths')::int) as v
         from app.audit_logs l where l.entity_id = ${quoted(cycleId)}
         order by l.seq desc limit 1`,
      ),
    ).toEqual({ action: 'CYCLE_RETIRED', label: CYCLE, months: 6 });
    await openFromMenu(admin, 'Cycles');
    await expect(admin.getByRole('main')).not.toContainText(CYCLE);
    await look(ada);
    await shot(admin, 'sg-cycles-after-retention');
    // The dashboard no longer counts a request to answer.
    await openFromMenu(admin, 'Dashboard');
    await expect(admin.getByTestId('open-requests')).toHaveCount(0);

    // The reviewee's report went with it; the answer to her request is hers to read.
    const ines = await as('ines');
    await ines.page.goto(orgUrl(SLUG));
    await expect(ines.page.locator('app-rail')).toContainText(REVIEWEE);
    // She has no report any more, so the menu offers none; the old address of the report shows nothing of it.
    await expect(
      ines.page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'My reports', exact: true }),
    ).toHaveCount(0);
    await ines.page.goto(orgUrl(SLUG, insideA[insideA.length - 1]));
    await ines.page.waitForLoadState('networkidle');
    await expect(ines.page.getByRole('main')).not.toContainText(/5 responses|4\.3|Keep doing/);
    await look(ines);
    await shot(ines.page, 'sg-report-after-retention');
    await ines.page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Data protection' })
      .click();
    await expect(ines.page.getByTestId('my-requests')).toContainText('Answered');
    await expect(ines.page.getByTestId('my-requests')).toContainText(ANSWERED);
    await look(ines);
    await shot(ines.page, 'sg-request-answered-member');
    await openFromMenu(admin, 'People');
    await expect(
      admin.getByRole('heading', { level: 1, name: 'People' }),
    ).toBeVisible();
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
      admin.getByRole('heading', { name: /^(Feedback, all the way round|360 peer review for your organisation)$/ }),
    ).toBeVisible();
    for (const key of ['orbit.rt', 'orbit.since', 'orbit.ws', 'orbit.mode']) {
      expect(await kept(admin, key), key).toBeNull();
    }
    // The address of a page inside the organisation now leads to sign-in, with nothing of the organisation on it.
    await admin.goto(orgUrl(SLUG, 'admin/users'));
    await expect(
      admin.getByRole('heading', { name: /^(Feedback, all the way round|360 peer review for your organisation)$/ }),
    ).toBeVisible();
    await expect(admin.locator('body')).not.toContainText(WORKSPACE);
    await expect(admin).not.toHaveTitle(new RegExp(WORKSPACE));
    await look(ada);
    // Signing in from there comes back to the page that was asked for.
    await admin.getByRole('button', { name: 'Continue with Google' }).first().click();
    await expect(admin).toHaveURL(orgUrl(SLUG, 'admin/users'));
    await expect(admin.getByRole('main')).toContainText('7 people');
  });

  await test.step('nothing invented, and no control of a hidden feature, was on any page walked', async () => {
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
