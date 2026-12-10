import type { Page } from '@playwright/test';
import { answerAndSubmit } from '../support/answering';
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
      await openFromMenu(page, 'My feedback');
      await answerAndSubmit(page, {
        cycle: CYCLE,
        rating: reviewer.rating,
        comment: reviewer.comment,
      });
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
    const responded = main.getByRole('region', { name: 'Who responded' });
    await expect(responded).toContainText(/Peers\s*:\s*3 responses/);
    const byGroup = main.getByRole('table', {
      name: 'Average rating by category and rater group',
    });
    await expect(
      byGroup.getByRole('row', { name: /^All 14 questions/ }),
    ).toContainText('4.3');

    // The group of two is withheld, with its marker.
    await expect(responded).toContainText(/Direct reports\s*:\s*Not shown/);
    await expect(
      main.getByText('Direct reports not shown', { exact: true }),
    ).toBeVisible();
    await expect(
      main.getByText(/Fewer than three direct reports responded/).first(),
    ).toBeVisible();

    // No number of theirs anywhere on the page. Those who are shown rated 4
    // or 5, so every average is 4.0 or more; the one smaller figure is the
    // gap between the others and the self-rating.
    const words = await main.innerText();
    const figures = words.match(/\b\d\.\d\b/g) ?? [];
    expect(figures.length).toBeGreaterThan(20);
    expect(figures.filter((figure) => Number(figure) < 4)).toEqual(['0.3']);
    const spread = main.getByRole('table', {
      name: 'How many ratings of each value were given',
    });
    await expect(
      spread
        .getByRole('row', { name: /^1 Never/ })
        .getByRole('cell')
        .first(),
    ).toHaveText('0');
    await expect(
      spread.getByRole('row', { name: /^2 / }).getByRole('cell').first(),
    ).toHaveText('0');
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
    for (const entry of entries) {
      expect(entry).toEqual({
        raterGroupType: 'DIRECT_REPORT',
        outcome: 'WITHHELD',
        reason: 'TOO_FEW_RESPONSES',
        minimum: 3,
      });
    }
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
