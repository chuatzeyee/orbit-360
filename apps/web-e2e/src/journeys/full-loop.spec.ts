import type { Page } from '@playwright/test';
import { answerAndSubmit, continuePastNotice } from '../support/answering';
import {
  activate,
  addAssignment,
  addReviewee,
  createDraftCycle,
  generateAssignments,
  removeAssignment,
} from '../support/cycle';
import {
  dialog,
  expect,
  openFromMenu,
  signInAs,
  test,
  type Answered,
} from '../support/site';

const CYCLE = 'Winter feedback round';
const REVIEWEE = 'Ines Okafor';

/**
 * Who answers, and what. Everyone whose answers may be shown rates 4 or 5.
 * The two direct reports rate 1 and 2, so any figure that took them in would
 * fall below 4, and their words carry a marker found nowhere else.
 */
const REVIEWERS = [
  { name: 'Ines Okafor', rating: 4, comment: 'My own view, steady.' },
  { name: 'Helena Brook', rating: 4, comment: 'From her manager, clear.' },
  { name: 'Tomasz Vale', rating: 4, comment: 'A peer says, dependable.' },
  { name: 'Kofi Mensah-Reid', rating: 5, comment: 'A peer says, generous.' },
  { name: 'Mei Tanaka-Wells', rating: 4, comment: 'A peer says, thoughtful.' },
  { name: 'Jonas Lindqvist', rating: 1, comment: 'withheld-words-jonas' },
  { name: 'Aroha Parata', rating: 2, comment: 'withheld-words-aroha' },
] as const;
const WITHHELD_WORDS = /withheld-words/;

/** Every object anywhere in a value, with the path to it. */
function objectsIn(value: unknown, found: object[] = []): object[] {
  if (value && typeof value === 'object') {
    found.push(value);
    Object.values(value).forEach((inner) => objectsIn(inner, found));
  }
  return found;
}

/** What a body may say about a withheld group: that it is withheld, why, and the minimum. Nothing else. */
function directReportEntries(answers: readonly Answered[]): object[] {
  return answers
    .flatMap((answer) => objectsIn(answer.body))
    .filter(
      (entry) =>
        (entry as { raterGroupType?: unknown }).raterGroupType ===
        'DIRECT_REPORT',
    );
}

async function closeAndRelease(page: Page): Promise<void> {
  await openFromMenu(page, 'Cycles');
  await page.getByRole('link', { name: CYCLE }).first().click();
  await page.getByRole('button', { name: 'Close cycle' }).click();
  await expect(dialog(page)).toContainText('All assignments are submitted');
  await dialog(page).getByRole('button', { name: 'Close cycle' }).click();
  await expect(page.getByText('Results are ready, not released')).toBeVisible();
  await page.getByRole('button', { name: 'Release results' }).click();
  await dialog(page).getByRole('button', { name: 'Release results' }).click();
  await expect(page.getByText('Results are released')).toBeVisible();
}

test('a cycle from creation to the reviewee reading the report, with a group of two withheld', async ({
  page,
  watch,
}) => {
  test.setTimeout(300_000);

  await test.step('the HR administrator creates and activates the cycle', async () => {
    await signInAs(page, 'Priya Castellan');
    await createDraftCycle(page, { name: CYCLE, survey: /Working together/ });
    await addReviewee(page, REVIEWEE);
    // From the reporting line: herself, her manager and her three direct reports.
    await generateAssignments(page);
    for (const peer of [
      'Tomasz Vale',
      'Kofi Mensah-Reid',
      'Mei Tanaka-Wells',
    ]) {
      await addAssignment(page, REVIEWEE, peer, 'Peers');
    }
    // Leaves a direct-report group of two, below the minimum of three.
    await removeAssignment(page, 'Dmitri Volkov', REVIEWEE);
    await expect(page.getByText('Showing 7 of 7')).toBeVisible();
    await activate(page);
  });

  for (const reviewer of REVIEWERS) {
    await test.step(`${reviewer.name} answers and submits`, async () => {
      await signInAs(page, reviewer.name);
      // The reviewee is told of the cycle on arrival, the others on the form.
      const onArrival =
        reviewer.name === REVIEWEE && (await continuePastNotice(page));
      await openFromMenu(page, 'My feedback');
      const met = await answerAndSubmit(page, {
        cycle: CYCLE,
        rating: reviewer.rating,
        comment: reviewer.comment,
      });
      // The cycle has a purpose, so each reviewer meets its notice once; a
      // short comment draws a note, and the feedback is submitted all the same.
      expect(met.notice !== onArrival).toBe(true);
      expect(onArrival).toBe(reviewer.name === REVIEWEE);
      expect(met.notes).toContain('Brief, an example helps');
    });
  }

  await test.step('before release the reviewee has no report of this cycle', async () => {
    await signInAs(page, REVIEWEE);
    await openFromMenu(page, 'Reports');
    await expect(
      page.getByRole('heading', { name: 'My reports' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: CYCLE })).toHaveCount(0);
  });

  await test.step('the administrator closes the cycle and releases the results', async () => {
    await signInAs(page, 'Priya Castellan');
    await closeAndRelease(page);
  });

  await test.step('the reviewee reads the report', async () => {
    await signInAs(page, REVIEWEE);
    // From here on, every answer is one this reviewee was given.
    watch.forgetAnswers();
    await openFromMenu(page, 'Reports');
    await page
      .locator('article')
      .filter({ hasText: CYCLE })
      .getByRole('link', { name: 'Open report' })
      .click();
    const main = page.getByRole('main');
    await expect(
      main.getByRole('heading', { level: 1, name: REVIEWEE }),
    ).toBeVisible();

    // The peer group of three shows, with its figure.
    const group = (type: string) => main.locator(`[data-group="${type}"]`);
    await expect(group('PEER')).toContainText('3 responses');
    await expect(main.locator('[data-figure="overall"]')).toContainText('4.3');
    await expect(main.locator('[data-figure="self"]')).toContainText('4.0');
    await expect(main.locator('.difference')).toContainText('0.3');

    // The group of two is withheld, with its marker: no count and no figure.
    await expect(group('DIRECT_REPORT')).toContainText('Not shown');
    await expect(group('DIRECT_REPORT')).toContainText(
      /Fewer than three direct reports responded/,
    );
    expect(await group('DIRECT_REPORT').innerText()).not.toMatch(/\d/);

    // No number of theirs anywhere on the page. Those who are shown rated 4
    // or 5, so every average is 4.0 or more; the two smaller figures are gaps:
    // the one the report's own sentence names, and on the summary the
    // difference between others (4.3) and self (4.0).
    // The summary, and every page of the whole report as it goes to paper.
    const summary = await main.innerText();
    await page.emulateMedia({ media: 'print' });
    const sheets = page.locator('body > .nv-print');
    await expect(sheets.locator('.nv-sheet').first()).toBeAttached();
    const words = `${summary}\n${await sheets.innerText()}`;
    await page.emulateMedia({ media: null });
    const figures = words.match(/\b\d\.\d\b/g) ?? [];
    expect(figures.length).toBeGreaterThan(20);
    expect(
      [...new Set(figures.filter((figure) => Number(figure) < 4))].sort(),
    ).toEqual(['0.3', '1.0']);
    expect(words).not.toMatch(WITHHELD_WORDS);
    expect(words).toContain('A peer says, generous.');

    // Nor in anything the page was given.
    const report = watch.answers.filter((answer) =>
      /^\/reports\/cycles\/[^/]+\/ratees\/[^/]+$/.test(answer.path),
    );
    expect(report.length).toBeGreaterThan(0);
    expect(report.every((answer) => answer.status === 200)).toBe(true);
    for (const answer of watch.answers) {
      expect(answer.text, `${answer.method} ${answer.path}`).not.toMatch(
        WITHHELD_WORDS,
      );
    }
    const entries = directReportEntries(watch.answers);
    expect(entries.length).toBeGreaterThan(10);
    // Every entry of the group, in the report's figures and in the pages of its
    // design alike, says that it is not shown and the minimum, and nothing more.
    for (const entry of entries) {
      expect([
        {
          raterGroupType: 'DIRECT_REPORT',
          outcome: 'WITHHELD',
          reason: 'TOO_FEW_RESPONSES',
          minimum: 3,
        },
        {
          raterGroupType: 'DIRECT_REPORT',
          label: 'Direct reports',
          outcome: 'WITHHELD',
          minimum: 3,
        },
        // The cycle's notice: how the group was set up, which every reviewer is told.
        { raterGroupType: 'DIRECT_REPORT', isAnonymous: true, minimum: 3 },
      ]).toContainEqual(entry);
    }

    // The guide: worked out on the device, from the report already here.
    const sentBefore = watch.answers.length;
    await main.getByRole('button', { name: 'Guide' }).click();
    const guide = main.getByRole('region', { name: 'Guide' });
    await expect(guide.getByRole('tab')).toHaveText([
      'Strengths',
      'Gaps',
      'Spread',
      'Comments',
      'Plan',
    ]);
    await guide.getByRole('tab', { name: 'Gaps' }).click();
    await expect(guide.getByTestId('withheld')).toHaveText(
      'Direct reports not shown',
    );
    for (const step of ['Spread', 'Comments']) {
      await guide.getByRole('tab', { name: step }).click();
      expect(await guide.innerText()).not.toMatch(WITHHELD_WORDS);
    }
    await guide.getByRole('tab', { name: 'Plan' }).click();
    await guide.getByLabel('Goal 1').fill('Ask for one example after each review');
    await page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write']);
    await guide.getByRole('button', { name: 'Copy' }).click();
    await expect(guide.getByRole('button', { name: 'Copied' })).toBeVisible();
    const plan = await page.evaluate(() => navigator.clipboard.readText());
    expect(plan).toContain(`My plan, ${CYCLE}`);
    expect(plan).toContain('1. Ask for one example after each review');
    expect(plan).not.toMatch(/\b\d\.\d\b/);
    // Reading the guide and writing the plan asked the backend for nothing.
    expect(watch.answers.length).toBe(sentBefore);
    const averages = report
      .flatMap((answer) => objectsIn(answer.body))
      .map((entry) => (entry as { average?: unknown }).average)
      .filter((average): average is number => typeof average === 'number');
    expect(averages.length).toBeGreaterThan(20);
    expect(Math.min(...averages)).toBeGreaterThanOrEqual(4);
  });

  await test.step('her manager can read it too, and a colleague cannot', async () => {
    const address = page.url();
    await signInAs(page, 'Helena Brook');
    await page.goto(address);
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1, name: REVIEWEE }),
    ).toBeVisible();
    await signInAs(page, 'Jonas Lindqvist');
    watch.forgetAnswers();
    await page.goto(address);
    await expect(page.getByRole('main')).not.toContainText('Who responded');
    await expect
      .poll(() =>
        watch.answers
          .filter((answer) => answer.path.includes('/ratees/'))
          .map((answer) => answer.status),
      )
      .toEqual([403]);
  });
});
