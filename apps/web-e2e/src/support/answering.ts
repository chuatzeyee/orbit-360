import type { Locator, Page } from '@playwright/test';
import { dialog, expect } from './site';

export interface Answers {
  /** The cycle whose form to open, as the landing page names it. */
  readonly cycle: string;
  /** The value given to every rating on the 1 to 5 scale and to every slider. */
  readonly rating: number;
  /** Written into every comment box. */
  readonly comment: string;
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
 * As the signed-in reviewer: opens the one form of the cycle from My
 * feedback, answers every question of every section, submits and confirms.
 */
export async function answerAndSubmit(
  page: Page,
  answers: Answers,
): Promise<void> {
  await formOf(page, answers.cycle).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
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
    for (const box of await main.getByRole('textbox').all()) {
      await box.fill(answers.comment);
    }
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
}
