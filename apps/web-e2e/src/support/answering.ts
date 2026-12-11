import type { Locator, Page } from '@playwright/test';
import { dialog, expect } from './site';

export interface Answers {
  /** The cycle whose form to open, as the landing page names it. */
  readonly cycle: string;
  /** The value given to every rating on the 1 to 5 scale and to every slider. */
  readonly rating: number;
  /** Written into every comment box. */
  readonly comment: string;
  /**
   * A first wording, written into every comment box before the one that
   * stays, with the notes the check of its wording must then show.
   */
  readonly draft?: { readonly comment: string; readonly notes: readonly string[] };
  /** Words the cycle's notice must hold, where it is shown. */
  readonly noticeHolds?: readonly string[];
}

/** Waits for the page's transitions to end, so that what is on it is what stays. */
async function settled(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter((animation) => {
          const timing = animation.effect?.getComputedTiming();
          return timing?.iterations !== Infinity;
        })
        .map((animation) => animation.finished),
    ),
  );
}

/**
 * The row of My feedback that holds the one form of a cycle. A row names its
 * cycle where the list holds more than one; where it holds one, the head does.
 */
export function formOf(page: Page, cycle: string): Locator {
  const rows = page.getByRole('main').locator('.to-do tbody tr');
  return rows
    .filter({ hasText: cycle })
    .or(
      page
        .getByRole('main')
        .filter({
          has: page.locator('app-instrument-head', { hasText: cycle }),
        })
        .locator('.to-do tbody tr'),
    )
    .first();
}

/**
 * The notice of a cycle with a purpose stands over the page until Continue.
 * A cycle of the seeded data has none, and nothing is then waited for long.
 */
export async function continuePastNotice(
  page: Page,
  holds: readonly string[] = [],
): Promise<boolean> {
  const notice = page.getByRole('dialog', { name: 'Notice' });
  const shown = await notice
    .waitFor({ state: 'visible', timeout: 2_000 })
    .then(() => true, () => false);
  if (shown) {
    for (const words of holds) {
      await expect(notice).toContainText(words);
    }
    await notice.getByRole('button', { name: 'Continue' }).click();
    await expect(notice).toBeHidden();
  }
  return shown;
}

/** What the reviewer met on the way: the cycle's notice, and notes about the wording of a comment. */
export interface Met {
  readonly notice: boolean;
  readonly notes: readonly string[];
}

/**
 * As the signed-in reviewer: opens the one form of the cycle from My
 * feedback, answers every question of every section, submits and confirms.
 */
export async function answerAndSubmit(
  page: Page,
  answers: Answers,
): Promise<Met> {
  await formOf(page, answers.cycle).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const notice = await continuePastNotice(page, answers.noticeHolds);
  const notes: string[] = [];
  const main = page.getByRole('main');
  const next = page.getByRole('button', { name: /^Continue to / });
  // One section at a time, or all on one page: either way, until no section follows.
  for (let section = 0; section < 20; section += 1) {
    await expect(main.getByRole('heading', { level: 2 }).first()).toBeVisible();
    // A section is answerable once its first question is drawn: a backend
    // that answers over the network draws it a moment after the heading.
    await expect(
      main
        .getByRole('radiogroup')
        .or(main.getByRole('slider'))
        .or(main.getByRole('textbox'))
        .first(),
    ).toBeVisible();
    await settled(page);
    // By keyboard: a star or a numbered button is drawn above each input, and
    // the bar that leads to the next section floats over the page.
    for (const group of await main.getByRole('radiogroup').all()) {
      const radio = group.getByRole('radio', {
        name: `${answers.rating} of 5`,
      });
      await radio.focus();
      await radio.press('Space');
      await expect(radio).toBeChecked();
    }
    for (const slider of await main.getByRole('slider').all()) {
      await slider.fill(String(answers.rating));
    }
    const boxes = await main.getByRole('textbox').all();
    for (const box of boxes) {
      if (answers.draft) {
        const noted = box
          .locator('xpath=ancestor::*[contains(@class, "box")][1]')
          .getByTestId('comment-notes')
          .getByRole('listitem');
        await box.fill(answers.draft.comment);
        await box.blur();
        await expect(noted).toHaveText([...answers.draft.notes]);
      }
      await box.fill(answers.comment);
      // Leaving the box settles the check of its wording, which never stops the answer.
      await box.blur();
    }
    // The notes are drawn on the frame after the box is left.
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    notes.push(
      ...(await main.locator('[data-testid="comment-notes"] li').allInnerTexts()),
    );
    if ((await next.count()) === 0) {
      break;
    }
    const heading = await main
      .getByRole('heading', { level: 2 })
      .first()
      .innerText();
    await next.click();
    await expect(
      main.getByRole('heading', { level: 2 }).first(),
    ).not.toHaveText(heading);
  }
  const submit = page.getByRole('button', { name: 'Submit feedback' });
  await expect(submit).toBeEnabled();
  await submit.click();
  await dialog(page).getByRole('button', { name: 'Submit feedback' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: /has been submitted/ }),
  ).toBeVisible();
  return { notice, notes };
}
