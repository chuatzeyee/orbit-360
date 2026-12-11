import type { Page } from '@playwright/test';
import { dialog, expect, openFromMenu } from './site';

export interface NewCycle {
  readonly name: string;
  /** Text of the survey version's option; the first on offer when left out. */
  readonly survey?: RegExp;
}

/** As an administrator: Cycles, Create cycle, the details, Save draft. Ends on the new cycle's overview. */
export async function createDraftCycle(
  page: Page,
  cycle: NewCycle,
): Promise<void> {
  await openFromMenu(page, 'Cycles');
  await page.getByRole('link', { name: 'Create cycle' }).first().click();
  await page.getByLabel('Name', { exact: true }).fill(cycle.name);
  const version = page.getByLabel('Survey version');
  if (cycle.survey) {
    const option = version.locator('option', { hasText: cycle.survey });
    await version.selectOption(
      (await option.first().getAttribute('value')) ?? '',
    );
  } else {
    await version.selectOption({ index: 1 });
  }
  await page.getByLabel('Start date').fill('2026-12-01');
  await page.getByLabel('End date').fill('2027-01-31');
  await page.getByLabel('Purpose').selectOption({ label: 'Development' });
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: cycle.name }),
  ).toBeVisible();
}

const section = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Cycle sections' })
    .getByRole('link', { name: new RegExp(`^${name}`) });

export async function addReviewee(page: Page, name: string): Promise<void> {
  await section(page, 'Reviewees').click();
  await page.getByRole('button', { name: 'Add reviewees' }).first().click();
  const open = dialog(page);
  await open.getByRole('searchbox').fill(name);
  await open.getByRole('checkbox', { name: new RegExp(name) }).check();
  await open.getByRole('button', { name: 'Add reviewees' }).click();
  await expect(open).toBeHidden();
  await expect(
    page.getByRole('rowheader', { name: new RegExp(name) }),
  ).toBeVisible();
}

export async function generateAssignments(page: Page): Promise<void> {
  await section(page, 'Assignments').click();
  await page
    .getByRole('button', { name: 'Generate assignments' })
    .first()
    .click();
  await expect(page.getByText(/assignments? added/)).toBeVisible();
}

export async function addAssignment(
  page: Page,
  reviewee: string,
  reviewer: string,
  group: 'Peers' | 'Self' | 'Manager' | 'Direct reports',
): Promise<void> {
  await page
    .locator('app-page-header')
    .getByRole('button', { name: 'Add assignment' })
    .click();
  const open = dialog(page);
  const who = open.getByLabel('Reviewee');
  const option = who.locator('option', { hasText: reviewee });
  await who.selectOption((await option.first().getAttribute('value')) ?? '');
  await open.getByRole('searchbox').fill(reviewer);
  await open.getByRole('radio', { name: new RegExp(reviewer) }).check();
  await open.getByLabel('Rater group').selectOption({ label: group });
  await open.getByRole('button', { name: 'Add assignment' }).click();
  await expect(open).toBeHidden();
}

export async function removeAssignment(
  page: Page,
  reviewer: string,
  reviewee: string,
): Promise<void> {
  await page
    .getByRole('button', {
      name: `Remove ${reviewer}'s feedback on ${reviewee}`,
    })
    .click();
  await dialog(page).getByRole('button', { name: 'Remove assignment' }).click();
  await expect(dialog(page)).toBeHidden();
}

/** Ticks every group below the minimum, activates and confirms. */
export async function activate(page: Page): Promise<void> {
  await section(page, 'Overview').click();
  const below = page
    .getByRole('group', { name: 'Groups below the minimum' })
    .getByRole('checkbox');
  await expect(page.getByRole('heading', { name: 'Readiness' })).toBeVisible();
  for (const box of await below.all()) {
    await box.check();
  }
  await page.getByRole('button', { name: 'Activate cycle' }).click();
  await dialog(page).getByRole('button', { name: 'Activate cycle' }).click();
  await expect(page.getByRole('button', { name: 'Close cycle' })).toBeVisible();
}
