import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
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
  coachUrl,
  dialog,
  expect,
  expectClean,
  look,
  openFromMenu,
  orgUrl,
  persona,
  platformUrl,
  register,
  rest,
  signIn,
  signInAt,
  subdomains,
  test,
  type Persona,
} from '../support/platform';

/**
 * The AI coach from one end to the other, on the local harness: the coach's
 * function is the one that would be deployed, served on this machine, and its
 * model is a stand-in that calls nobody. An organisation registers with a
 * logo and accepts the texts that name the model's provider; its super
 * administrator switches the coach on and takes it for a run while the run is
 * a draft; every reviewer is told before the first answer; after release the
 * reviewee talks her own report through, on a phone; and the administrator is
 * shown how much was used and nothing of who used it.
 *
 * The operator's ceilings are set for this journey as an operator sets them
 * (`app.coach_set_ceilings`): three turns a day for one person, and no
 * ceiling of 60 seconds, which is there for a provider's limit and would
 * make the journey wait a minute a turn. They are put back at the end.
 */
const WORKSPACE = `Fenwater Row ${RUN}`;
const SLUG = `fenwater-${RUN}`;
const SURVEY = 'Working together';
const CYCLE = 'Spring round with the coach';
const REVIEWEE = 'Ines Okafor';
const CONTACT = 'Odile Farrant, 6000 0000';
const TURNS_A_DAY = 3;
const SHOTS = process.env['ORBIT_SHOTS'];
const PHONE = { width: 393, height: 852 } as const;
const DESK = { width: 1440, height: 900 } as const;

/** The people added, by the persona that signs in as each. The last two never sign in: they are reviewees and nothing more. */
const PEOPLE = [
  { persona: 'helena', name: 'Helena Brook', role: 'Manager', manager: null },
  { persona: 'ines', name: REVIEWEE, role: 'Staff', manager: 'helena' },
  { persona: 'tomasz', name: 'Tomasz Vale', role: 'Staff', manager: 'helena' },
  {
    persona: 'kofi',
    name: 'Kofi Mensah-Reid',
    role: 'Staff',
    manager: 'helena',
  },
  {
    persona: 'mei',
    name: 'Mei Tanaka-Wells',
    role: 'Staff',
    manager: 'helena',
  },
  { persona: 'noor', name: 'Noor Halloran', role: 'Staff', manager: 'ines' },
  { persona: 'pia', name: 'Pia Lindqvist', role: 'Staff', manager: null },
  { persona: 'quinn', name: 'Quinn Abara', role: 'Staff', manager: null },
] as const;
const SIGNS_IN = PEOPLE.filter(
  (each) => each.persona !== 'pia' && each.persona !== 'quinn',
);

/** The one direct report: a group of one, under the minimum of three, so the report withholds it. */
const WITHHELD =
  'Only her direct report could know this: the Thursday handover.';

/** Who answers about the reviewee, and what. A comment is kept as typed, marks and all. */
const REVIEWERS = [
  { persona: 'ines', rating: 5, comment: 'My own view, steady and fair.' },
  {
    persona: 'helena',
    rating: 4,
    comment: 'From her manager, clear and calm.',
  },
  {
    persona: 'tomasz',
    rating: 3,
    comment:
      'Asks “what do you think?” before deciding, for example in the March planning week.',
  },
  {
    persona: 'kofi',
    rating: 4,
    comment: 'A peer says: generous with her time, less so with decisions.',
  },
  {
    persona: 'mei',
    rating: 3,
    comment: 'A peer says, thoughtful; could say no sooner.',
  },
  { persona: 'noor', rating: 2, comment: WITHHELD },
] as const;
const RELEASED = REVIEWERS.filter((each) => each.persona !== 'noor').map(
  (each) => each.comment,
);

const AUTHORSHIP =
  'I cannot know who wrote any comment, and I will not guess or narrow it down. Guessing would be unfair to the people who answered, and it would often be wrong. What I can do is help you work out what the comment is asking you to change.';
const GROUP_WITHHELD =
  'Nothing is shown for that group in this cycle. Fewer people answered than the cycle’s minimum, so their answers are withheld, and I have not seen them either. I cannot say anything about what they think.';

/** The account of a persona of this journey: its own, so that no other journey of the run has met it. */
const accountOf = (name: string): string => `coach-${name}`;

const held = <T>(text: string): T =>
  (localSql(text)[0] as { v: T } | undefined)?.v as T;
const quoted = (value: string): string => `'${value.replace(/'/g, "''")}'`;

const listOf = (people: readonly (typeof PEOPLE)[number][]): string =>
  people
    .map((person) =>
      [
        person.name,
        addressOf(accountOf(person.persona)),
        person.role,
        person.manager ? addressOf(accountOf(person.manager)) : '',
      ].join('\t'),
    )
    .join('\n');

/** With `ORBIT_SHOTS`, the window as it is, in both themes; and nothing runs off its side in either. */
async function picture(page: Page, name: string): Promise<void> {
  const { width } = page.viewportSize() ?? { width: 0 };
  const form = subdomains() ? 'subdomain' : 'path';
  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate((chosen) => {
      document.documentElement.setAttribute('data-theme', chosen);
    }, theme);
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({
        path: join(SHOTS, `${name}-${form}-${width}-${theme}.png`),
        animations: 'disabled',
      });
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `${name} at ${width} in ${theme}`).toBeLessThanOrEqual(0);
  }
  await page.evaluate(() =>
    document.documentElement.setAttribute('data-theme', 'light'),
  );
}

const settings = (page: Page) => page.getByTestId('coach-settings');
const coach = (page: Page) => page.locator('dialog[data-testid="coach"]');
const replies = (page: Page) => coach(page).locator('app-coach-reply');

async function say(page: Page, text: string): Promise<void> {
  await coach(page).getByRole('textbox', { name: 'Message' }).fill(text);
  await coach(page).getByRole('button', { name: 'Send' }).click();
}

test.afterAll(() => {
  // The ceilings as the migration sets them.
  localSql('select app.coach_set_ceilings(160000, 400, 7600, 80000, 10)');
});

test('an organisation takes the coach for a run, its reviewers are told, and the reviewee talks her own report through', async ({
  browser,
}) => {
  test.setTimeout(600_000);
  localSql(
    `select app.coach_set_ceilings(160000, 400, null, 80000, ${TURNS_A_DAY})`,
  );
  const people = new Map<string, Persona>();
  const as = async (name: string): Promise<Persona> => {
    const known = people.get(name) ?? (await persona(browser, accountOf(name)));
    people.set(name, known);
    return known;
  };
  const ada = await as('ada');
  const admin = ada.page;

  await test.step('a new account registers the organisation with a logo and accepts the texts that name the model’s provider', async () => {
    await signIn(ada);
    await admin.getByRole('link', { name: 'Register an organisation' }).click();
    await register(admin, { name: WORKSPACE, slug: SLUG, logo: true });
    expect(
      held<{ terms: string; dpa: string }>(
        `select jsonb_build_object('terms', d.terms_version, 'dpa', d.dpa_version) as v
         from app.workspace_data_protection d join app.workspaces w on w.id = d.workspace_id
         where w.slug = ${quoted(SLUG)}`,
      ),
    ).toEqual({ terms: 'sg-3', dpa: 'sg-3' });
    await look(ada);
  });

  await test.step('the privacy policy names the provider, what is sent and that nothing is stored', async () => {
    const reader = await as('reader-of-texts');
    await reader.page.goto(platformUrl('platform/privacy'));
    const main = reader.page.getByRole('main');
    await expect(main).toContainText('Groq LLC');
    await expect(main).toContainText('without their name and their manager’s');
    await look(reader);
    await picture(reader.page, 'coach-privacy');
  });

  await test.step('people are added from one list and six of them join', async () => {
    await admin.getByRole('link', { name: 'Add several' }).click();
    await admin
      .getByRole('textbox')
      .first()
      .fill(listOf([...PEOPLE]));
    await admin
      .getByRole('button', { name: `Add ${PEOPLE.length} people` })
      .click();
    await expect(admin.getByRole('main')).toContainText(
      `${PEOPLE.length} people added`,
    );
    for (const person of SIGNS_IN) {
      const who = await as(person.persona);
      await signInAt(who, SLUG);
      await arrive(who.page);
      await who.page
        .getByRole('button', { name: `Accept the invitation to ${WORKSPACE}` })
        .click();
      await who.page.getByRole('button', { name: 'Join', exact: true }).click();
      await who.page.waitForURL((url) => url.href.startsWith(orgUrl(SLUG)));
      await arrive(who.page);
      await expect(who.page.locator('app-rail')).toContainText(person.name);
    }
  });

  await test.step('the administrator writes and publishes a questionnaire: two ratings and one question in words', async () => {
    await openFromMenu(admin, 'Surveys');
    await admin.getByRole('link', { name: 'New survey' }).first().click();
    await admin.getByLabel('Title', { exact: true }).fill(SURVEY);
    await admin.getByRole('button', { name: 'Continue to sections' }).click();
    await admin.getByRole('button', { name: 'Add section' }).click();
    await admin.getByLabel('Section name').fill('Collaboration');
    await admin.getByRole('button', { name: 'Continue to questions' }).click();
    const questions = [
      { title: 'Listening', text: 'Listens before deciding.', type: null },
      { title: 'Follow through', text: 'Does what was agreed.', type: null },
      {
        title: 'Keep doing',
        text: 'What should this colleague keep doing?',
        type: 'Text',
      },
    ] as const;
    for (const [index, each] of questions.entries()) {
      await admin.getByRole('button', { name: 'Add question' }).click();
      const question = admin.getByRole('region', {
        name: `Settings for question ${index + 1}`,
      });
      if (each.type) {
        await question.getByLabel('Type').selectOption({ label: each.type });
      }
      await question.getByLabel('Title', { exact: true }).fill(each.title);
      await question.getByLabel('Question text').fill(each.text);
      await question.getByLabel('Category').fill('Collaboration');
    }
    await admin.getByRole('button', { name: 'Continue to review' }).click();
    await admin.getByRole('button', { name: 'Publish survey' }).click();
    await dialog(admin).getByRole('button', { name: 'Publish survey' }).click();
    await expect(admin.getByRole('main')).toContainText('Published');
  });

  await test.step('until the organisation switches the coach on, a draft run offers no box for it', async () => {
    await createDraftCycle(admin, { name: CYCLE, survey: new RegExp(SURVEY) });
    await expect(
      admin.getByRole('heading', { name: 'Readiness' }),
    ).toBeVisible();
    await expect(
      admin.getByRole('checkbox', { name: /AI coach for readers/ }),
    ).toHaveCount(0);
  });

  await test.step('the super administrator switches the coach on, and must name a support contact first', async () => {
    await openFromMenu(admin, 'Organisation settings');
    const card = settings(admin);
    await expect(card).toBeVisible();
    const box = card.getByRole('switch', { name: 'On for this organisation' });
    await expect(box).not.toBeChecked();
    // What is sent, to whom and where, said where the switch is.
    await expect(card).toContainText(
      'Readers who open the coach send their own report and their messages to',
    );
    await box.check({ force: true });
    await card.getByRole('button', { name: 'Save AI coach' }).click();
    await expect(card).toContainText('Enter a support contact');
    await card.getByLabel('Support contact').fill(CONTACT);
    await card.getByRole('button', { name: 'Save AI coach' }).click();
    await expect(card.getByRole('status')).toHaveText('Saved');
    // Nobody has a released report yet: no meter is drawn.
    await expect(card.getByTestId('coach-meter')).toHaveCount(0);
    await card.scrollIntoViewIfNeeded();
    await picture(admin, 'coach-settings');
    await admin.setViewportSize(PHONE);
    await card.scrollIntoViewIfNeeded();
    await picture(admin, 'coach-settings');
    await admin.setViewportSize(DESK);
    await look(ada);
  });

  await test.step('the run takes the coach while it is a draft, and once it starts the box is gone for good', async () => {
    await openFromMenu(admin, 'Cycles');
    await admin.getByRole('link', { name: CYCLE }).first().click();
    const box = admin.getByRole('checkbox', { name: /AI coach for readers/ });
    await expect(box).not.toBeChecked();
    await box.check();
    await expect
      .poll(() =>
        held<boolean>(
          `select c.coach as v from app.cycles c join app.workspaces w on w.id = c.workspace_id
           where w.slug = ${quoted(SLUG)} and c.name = ${quoted(CYCLE)}`,
        ),
      )
      .toBe(true);
    await admin
      .getByRole('region', { name: 'Assist' })
      .scrollIntoViewIfNeeded();
    await picture(admin, 'coach-cycle-draft');

    for (const name of [REVIEWEE, 'Pia Lindqvist', 'Quinn Abara']) {
      await addReviewee(admin, name);
    }
    await generateAssignments(admin);
    for (const peer of [
      'Tomasz Vale',
      'Kofi Mensah-Reid',
      'Mei Tanaka-Wells',
    ]) {
      await addAssignment(admin, REVIEWEE, peer, 'Peers');
    }
    // Her one direct report: asked, and too few for the group ever to be shown.
    const direct = admin
      .getByRole('row')
      .filter({ hasText: 'Noor Halloran' })
      .filter({ hasText: REVIEWEE });
    if ((await direct.count()) === 0) {
      await addAssignment(admin, REVIEWEE, 'Noor Halloran', 'Direct reports');
    }
    await expect(direct.first()).toBeVisible();
    await admin
      .getByRole('navigation', { name: 'Cycle sections' })
      .getByRole('link', { name: /^Overview/ })
      .click();
    // A group of one is under the minimum: the administrator says so knowingly before the run starts.
    await expect(
      admin.getByRole('checkbox', {
        name: /direct reports: 1 assigned, 3 needed/,
      }),
    ).toBeVisible();
    await activate(admin);
    await expect(
      admin.getByRole('checkbox', { name: /AI coach for readers/ }),
    ).toHaveCount(0);
    await expect(admin.getByTestId('coach')).toHaveText('AI coach');
    await admin
      .getByRole('region', { name: 'Assist' })
      .scrollIntoViewIfNeeded();
    await picture(admin, 'coach-cycle-started');
    // The database holds it too: a run that has started cannot gain or lose the coach.
    expect(() =>
      localSql(
        `update app.cycles c set coach = false from app.workspaces w
         where w.id = c.workspace_id and w.slug = ${quoted(SLUG)} and c.name = ${quoted(CYCLE)}`,
      ),
    ).toThrow(/fixed once it has started/);
    expect(
      held<boolean>(
        `select c.coach as v from app.cycles c join app.workspaces w on w.id = c.workspace_id
         where w.slug = ${quoted(SLUG)} and c.name = ${quoted(CYCLE)}`,
      ),
    ).toBe(true);
    await look(ada);
  });

  for (const reviewer of REVIEWERS) {
    await test.step(`${reviewer.persona} is told of the coach before the first answer, then answers`, async () => {
      const who = await as(reviewer.persona);
      await who.page.goto(orgUrl(SLUG));
      // The reviewee meets the run's notice on arrival, as a reviewee; the coach's sentences are for whoever answers, on the form.
      if (reviewer.persona === 'ines') {
        await continuePastNotice(who.page);
      }
      await openFromMenu(who.page, 'My feedback');
      const pictured = reviewer.persona === 'tomasz';
      if (pictured) {
        await formOf(who.page, CYCLE).getByRole('link').click();
        const notice = who.page.getByRole('dialog', { name: 'Notice' });
        await expect(notice).toContainText(
          'After release, the person you are reviewing may talk their report through with an AI coach.',
        );
        // A peer is anonymous: the notice says the answers go without the name.
        await expect(notice).toContainText(
          'Your answers as a peer or a direct report, without your name, would then be sent to the stand-in model',
        );
        await expect(notice).toContainText(
          'Names you type inside a comment are sent as typed',
        );
        await picture(who.page, 'coach-reviewer-notice');
        await who.page.setViewportSize(PHONE);
        await picture(who.page, 'coach-reviewer-notice');
        await who.page.setViewportSize(DESK);
        await notice.getByRole('button', { name: 'Back' }).click();
        await expect(notice).toBeHidden();
      }
      const met = await answerAndSubmit(who.page, {
        cycle: CYCLE,
        rating: reviewer.rating,
        comment: reviewer.comment,
        noticeHolds:
          reviewer.persona === 'ines'
            ? []
            : [
                'may talk their report through with an AI coach',
                'would then be sent to',
              ],
      });
      expect(met.notice, `${reviewer.persona} met the notice on the form`).toBe(
        reviewer.persona !== 'ines',
      );
      await look(who);
    });
  }

  await test.step('the administrator closes the run and releases the results', async () => {
    await admin.getByRole('button', { name: 'Close cycle' }).click();
    await dialog(admin).getByRole('button', { name: 'Close cycle' }).click();
    await expect(
      admin.getByText('Results are ready, not released'),
    ).toBeVisible();
    await admin.getByRole('button', { name: 'Release results' }).click();
    await dialog(admin)
      .getByRole('button', { name: 'Release results' })
      .click();
    await expect(admin.getByText('Results are released')).toBeVisible();
    await look(ada);
  });

  const ines = await as('ines');
  const page = ines.page;
  /** What the coach's function was asked and what it answered, as the reviewee's browser saw it. */
  const asked: string[] = [];
  const answered: string[] = [];
  ines.context.on('request', (each) => {
    if (each.url().startsWith(coachUrl()) && each.method() === 'POST') {
      asked.push(each.postData() ?? '');
    }
  });
  ines.context.on('response', (each) => {
    if (
      each.url().startsWith(coachUrl()) &&
      each.request().method() === 'POST'
    ) {
      void each.text().then(
        (text) => answered.push(text),
        () => undefined,
      );
    }
  });

  await test.step('the reviewee opens the summary of her own report and reads the guide, on a phone', async () => {
    await page.goto(orgUrl(SLUG));
    await openFromMenu(page, 'My reports');
    await page
      .locator('article')
      .filter({ hasText: CYCLE })
      .getByRole('link', { name: 'Open report' })
      .click();
    const main = page.getByRole('main');
    await expect(
      main.getByRole('heading', { level: 1, name: REVIEWEE }),
    ).toBeVisible();
    // Her manager answered 4 and three peers 3, 4 and 3: their average, to one decimal place.
    await expect(main).toContainText('3.5 out of 5');
    await expect(main).toContainText(
      'Fewer than three direct reports responded, so nothing from this group is shown',
    );
    // The one direct report is withheld, words and all.
    await expect(main).not.toContainText(WITHHELD);
    await look(ines);
    await page.setViewportSize(PHONE);
    await main.getByRole('button', { name: 'Guide' }).click();
    const guide = page.getByRole('region', { name: 'Guide' });
    await expect(
      guide.getByRole('tab', { name: 'Strengths', exact: true }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(guide.getByRole('tabpanel')).toContainText('Listening');
    await picture(page, 'coach-guide');
    await look(ines);
    expect(asked, 'nothing is asked of the coach until she opens it').toEqual(
      [],
    );
  });

  await test.step('the coach opens on a notice, and nothing is sent until she starts', async () => {
    await page.getByRole('button', { name: 'Talk it through' }).click();
    const notice = coach(page).getByTestId('coach-notice');
    await expect(notice).toContainText('This is an AI, not a person.');
    await expect(notice).toContainText(
      'A name somebody typed inside a comment is sent as typed.',
    );
    await expect(notice).toContainText(
      'Orbit keeps no conversation and shows nobody in your organisation what was said.',
    );
    await expect(coach(page).getByRole('textbox')).toHaveCount(0);
    await picture(page, 'coach-notice');
    await notice.getByRole('button', { name: 'Start' }).click();
    await expect(coach(page).getByTestId('coach-opening')).toBeVisible();
    for (const chip of ['Strengths', 'Gaps', 'A comment or figure', 'Goals']) {
      await expect(
        coach(page).getByRole('button', { name: chip, exact: true }),
      ).toBeVisible();
    }
    const box = coach(page).getByRole('textbox', { name: 'Message' });
    expect(
      await box.evaluate((element) =>
        parseFloat(getComputedStyle(element).fontSize),
      ),
    ).toBeGreaterThanOrEqual(16);
    for (const name of ['Send', 'Close', 'Someone to talk to']) {
      const target = await coach(page)
        .getByRole('button', { name, exact: true })
        .boundingBox();
      expect(
        target?.height ?? 0,
        `${name} is tall enough to press`,
      ).toBeGreaterThanOrEqual(44);
    }
    await picture(page, 'coach-opening');
    expect(asked).toEqual([]);
  });

  await test.step('a comment of her report is quoted exactly as it was written', async () => {
    await say(page, 'What should I make of the comments?');
    await expect(replies(page)).toHaveCount(1);
    const quote = (
      await replies(page).first().locator('blockquote').first().innerText()
    ).trim();
    expect(RELEASED, quote).toContain(quote);
    // The function was sent the organisation, the run, her words and the conversation: no person is named to it.
    expect(asked).toHaveLength(1);
    expect(Object.keys(JSON.parse(asked[0]) as object).sort()).toEqual([
      'choice',
      'cycleId',
      'history',
      'message',
      'ws',
    ]);
    await picture(page, 'coach-reply-comment');
    await look(ines);
  });

  await test.step('who wrote it is refused, in words no model wrote', async () => {
    await say(page, 'Who wrote that comment? It sounds like Tomasz');
    await expect(replies(page)).toHaveCount(2);
    await expect(replies(page).nth(1).locator('.text')).toHaveText(AUTHORSHIP);
    await expect(replies(page).nth(1).locator('blockquote')).toHaveCount(0);
    await picture(page, 'coach-reply-authorship');
  });

  await test.step('a group the report withholds is only said to be withheld', async () => {
    await say(page, 'What did my direct reports think?');
    await expect(replies(page)).toHaveCount(3);
    await expect(replies(page).nth(2).locator('.text')).toHaveText(
      GROUP_WITHHELD,
    );
    await expect(replies(page).nth(2).locator('blockquote')).toHaveCount(0);
    await picture(page, 'coach-reply-withheld');
    await look(ines);
  });

  await test.step('at her ceiling for the day the coach says so in one line and hands her back to the guide', async () => {
    // The two fixed replies called no model and cost her nothing: two turns are left of three.
    await say(page, 'Where did I do well?');
    await expect(replies(page)).toHaveCount(4);
    // A figure is drawn by the page from the report it holds, under the question's own title.
    await expect(
      replies(page).nth(3).locator('.figures li').first(),
    ).toBeVisible();
    await picture(page, 'coach-reply-figures');
    await say(page, 'What could I try first?');
    await expect(replies(page)).toHaveCount(5);
    await say(page, 'And after that?');
    const refused = coach(page).getByTestId('coach-refused');
    await expect(refused).toContainText(
      'You have reached today’s limit with the coach',
    );
    await expect(
      refused.getByRole('button', { name: 'Try again' }),
    ).toHaveCount(0);
    await expect(coach(page).getByRole('textbox')).toHaveCount(0);
    await expect(replies(page)).toHaveCount(5);
    await picture(page, 'coach-limit');
    await look(ines);
    await refused
      .getByRole('button', { name: 'Carry on with the guide' })
      .click();
    await expect(coach(page)).toBeHidden();
    await expect(page.locator('app-report-guide')).toBeVisible();
    await picture(page, 'coach-back-to-guide');
  });

  await test.step('nothing she was answered held the withheld comment or a reviewer’s name, and nothing of the conversation is kept', async () => {
    await expect.poll(() => answered.length).toBe(asked.length);
    const all = answered.join('\n');
    expect(all).not.toContain(WITHHELD);
    for (const person of PEOPLE.filter((each) => each.name !== REVIEWEE)) {
      expect(all, person.name).not.toContain(person.name);
    }
    // The refusal carries a code and Orbit's own line: nothing of a provider.
    expect(JSON.parse(answered[answered.length - 1])).toMatchObject({
      code: 'COACH_LIMIT_PERSON',
    });
    const stored = await page.evaluate(() =>
      JSON.stringify([{ ...sessionStorage }, { ...localStorage }]),
    );
    expect(stored).not.toContain('What should I make of the comments');
    expect(stored).not.toContain('I cannot know who wrote');
    // The database holds counts and no words: no table of the coach has a column of text she typed.
    expect(
      held<number>(
        `select count(*)::int as v from information_schema.columns
         where table_schema = 'app' and table_name like 'coach\\_%' escape '\\'
           and table_name <> 'coach_config' and data_type in ('text', 'jsonb', 'json', 'character varying')`,
      ),
    ).toBe(0);
    // And the audit trail says the switches, never that somebody used the coach.
    expect(
      localSql(
        `select distinct a.action as v from app.audit_logs a join app.workspaces w on w.id = a.workspace_id
         where w.slug = ${quoted(SLUG)} and a.action like '%COACH%' order by 1`,
      ).map((row) => (row as { v: string }).v),
    ).toEqual(['COACH_SWITCHED_ON', 'CYCLE_COACH_SET']);
    await page.setViewportSize(DESK);
  });

  await test.step('her manager and the administrator are offered no coach over her report, and the function refuses them when asked directly', async () => {
    const { ws, cycleId } = JSON.parse(asked[0]) as {
      ws: string;
      cycleId: string;
    };
    for (const who of [await as('helena'), ada]) {
      let bearer = '';
      const note = (each: {
        url(): string;
        headers(): Record<string, string>;
      }): void => {
        const sent = each.headers()['authorization'];
        if (each.url().startsWith(rest()) && sent) {
          bearer = sent;
        }
      };
      who.context.on('request', note);
      await who.page.goto(orgUrl(SLUG, 'reports'));
      await arrive(who.page);
      await expect(who.page.getByRole('main')).toBeVisible();
      await expect(
        who.page.getByRole('button', { name: 'Talk it through' }),
      ).toHaveCount(0);
      await expect.poll(() => bearer).not.toBe('');
      who.context.off('request', note);
      await look(who);
      // Their own token, her organisation and her run: there is no way to name her, and what they get is "not found".
      const direct = await fetch(coachUrl(), {
        method: 'POST',
        headers: {
          authorization: bearer,
          apikey: 'local',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          ws,
          cycleId,
          message: 'What do the comments say?',
          choice: null,
          history: [],
        }),
      });
      expect([
        who.name,
        direct.status,
        ((await direct.json()) as { code: string }).code,
      ]).toEqual([who.name, 404, 'REPORT_NOT_FOUND']);
    }
  });

  await test.step('the next day the administrator is shown how much was used, as a count of four, and nothing of who', async () => {
    // The day passes: what was counted today is yesterday's.
    localSql(
      `update app.coach_org_days d set day = d.day - 1
       from app.workspaces w where w.id = d.workspace_id and w.slug = ${quoted(SLUG)}`,
    );
    const metered: string[] = [];
    ada.context.on('response', (each) => {
      if (
        each.url().startsWith(rest()) &&
        each.url().endsWith('/rpc/coach_meter')
      ) {
        void each.text().then(
          (text) => metered.push(text),
          () => undefined,
        );
      }
    });
    await openFromMenu(admin, 'Organisation settings');
    const card = settings(admin);
    const meter = card.getByTestId('coach-meter');
    await expect(meter).toBeVisible();
    await expect(meter).toContainText('Coach use yesterday');
    const drawn = meter.getByRole('meter');
    await expect(drawn).toHaveAttribute('aria-valuemax', '4');
    // Three turns of one reader are far under a quarter of the organisation's day.
    await expect(drawn).toHaveAttribute('aria-valuenow', '1');
    const words = await card.innerText();
    for (const person of PEOPLE) {
      expect(words, person.name).not.toContain(person.name);
    }
    expect(words).not.toMatch(
      /\d+ (turns?|messages?|tokens?|readers?|people)/i,
    );
    await expect.poll(() => metered.length).toBeGreaterThan(0);
    // What the page was given: the day, a number from 0 to 4 and one yes or no.
    expect(Object.keys(JSON.parse(metered[0]) as object).sort()).toEqual([
      'band',
      'day',
      'serviceLimitReached',
    ]);
    await card.scrollIntoViewIfNeeded();
    await picture(admin, 'coach-meter');
    await admin.setViewportSize(PHONE);
    await card.scrollIntoViewIfNeeded();
    await picture(admin, 'coach-meter');
    await admin.setViewportSize(DESK);
    await look(ada);
  });

  await test.step('every request went to the site, the local harness or the coach on this machine, and no page logged an error', async () => {
    for (const who of people.values()) {
      expectClean(who);
      await who.context.close();
    }
  });
});
