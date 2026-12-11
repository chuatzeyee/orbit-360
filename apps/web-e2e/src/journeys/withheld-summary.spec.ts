import { answerAndSubmit } from '../support/answering';
import {
  activate,
  addAssignment,
  addReviewee,
  createDraftCycle,
  generateAssignments,
  removeAssignment,
} from '../support/cycle';
import { dialog, expect, openFromMenu, signInAs, test } from '../support/site';

/**
 * The summary of a report says nothing of a group under its minimum: two
 * cycles that differ only in what the two direct reports of one reviewee
 * gave (their ratings and what they wrote) give that reviewee the same
 * summary, word for word and element for element.
 */

const CYCLE = 'Winter feedback round';
const REVIEWEE = 'Ines Okafor';
/** Whoever is shown: the reviewee, her manager and three peers. */
const SHOWN = [
  { name: 'Ines Okafor', rating: 4, comment: 'My own view, steady.' },
  { name: 'Helena Brook', rating: 4, comment: 'From her manager, clear.' },
  { name: 'Tomasz Vale', rating: 4, comment: 'A peer says, dependable.' },
  { name: 'Kofi Mensah-Reid', rating: 5, comment: 'A peer says, generous.' },
  { name: 'Mei Tanaka-Wells', rating: 4, comment: 'A peer says, thoughtful.' },
];
/** The two direct reports, who are too few to be shown, answering in two quite different ways. */
const HELD = {
  low: [
    { name: 'Jonas Lindqvist', rating: 1, comment: 'held-words-of-the-first' },
    { name: 'Aroha Parata', rating: 2, comment: 'held-words-of-the-second' },
  ],
  high: [
    {
      name: 'Jonas Lindqvist',
      rating: 5,
      comment: 'quite another thing entirely, and longer',
    },
    { name: 'Aroha Parata', rating: 3, comment: '' },
  ],
} as const;

const seen: Record<string, { text: string; markup: string }> = {};

test.describe.serial('a summary and a group that is not shown', () => {
  for (const [variant, few] of Object.entries(HELD)) {
    test(`the summary is drawn where the group under its minimum answered ${variant}`, async ({
      page,
    }) => {
      test.slow();
      await signInAs(page, 'Priya Castellan');
      await createDraftCycle(page, { name: CYCLE, survey: /Working together/ });
      await addReviewee(page, REVIEWEE);
      await generateAssignments(page);
      for (const peer of [
        'Tomasz Vale',
        'Kofi Mensah-Reid',
        'Mei Tanaka-Wells',
      ]) {
        await addAssignment(page, REVIEWEE, peer, 'Peers');
      }
      await removeAssignment(page, 'Dmitri Volkov', REVIEWEE);
      await activate(page);
      for (const reviewer of [...SHOWN, ...few]) {
        await signInAs(page, reviewer.name);
        await openFromMenu(page, 'My feedback');
        await answerAndSubmit(page, {
          cycle: CYCLE,
          rating: reviewer.rating,
          comment: reviewer.comment,
        });
      }
      await signInAs(page, 'Priya Castellan');
      await openFromMenu(page, 'Cycles');
      await page.getByRole('link', { name: CYCLE }).first().click();
      await page.getByRole('button', { name: 'Close cycle' }).click();
      await dialog(page).getByRole('button', { name: 'Close cycle' }).click();
      await page.getByRole('button', { name: 'Release results' }).click();
      await dialog(page)
        .getByRole('button', { name: 'Release results' })
        .click();
      await expect(page.getByText('Results are released')).toBeVisible();

      await signInAs(page, REVIEWEE);
      await openFromMenu(page, 'Reports');
      await page
        .locator('article')
        .filter({ hasText: CYCLE })
        .getByRole('link', { name: 'Open report' })
        .click();
      const summary = page.getByRole('main').locator('app-report-summary');
      await expect(summary.locator('[data-figure="overall"]')).toContainText(
        '4.3',
      );
      const held = summary.locator('.groups li[data-state="NOT_SHOWN"]');
      await expect(held).toHaveCount(1);
      await expect(held).toContainText('Not shown');
      // The group is said to be left out once, on its own line: no box repeats it, and nothing calls it an error.
      await expect(summary).not.toContainText('not an error');
      seen[variant] = {
        text: await summary.innerText(),
        markup: await summary.evaluate((el) => el.outerHTML),
      };
      for (const one of Object.values(HELD).flat()) {
        if (one.comment) {
          expect(seen[variant].text).not.toContain(one.comment);
        }
      }
    });
  }

  test('the two summaries are the same, word for word and element for element', () => {
    expect(Object.keys(seen)).toEqual(['low', 'high']);
    expect(seen['high'].text).toBe(seen['low'].text);
    expect(seen['high'].markup).toBe(seen['low'].markup);
  });
});
