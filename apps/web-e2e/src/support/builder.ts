import type { Locator, Page } from '@playwright/test';
import { dialog, expect } from './site';

/** The parts of the report builder a journey works with. */

export const inspector = (page: Page): Locator =>
  page.getByRole('complementary', { name: 'Settings' });
export const pages = (page: Page): Locator =>
  page.getByRole('navigation', { name: 'Pages' });
export const canvas = (page: Page): Locator => page.locator('app-canvas');
export const sheet = (page: Page): Locator => page.locator('app-sheet');
export const blockOn = (page: Page, name: RegExp): Locator =>
  canvas(page).getByRole('button', { name });
export const tab = (page: Page, name: string): Locator =>
  inspector(page).getByRole('tab', { name, exact: true });
export const pick = (page: Page, label: string, option: string): Promise<string[]> =>
  inspector(page)
    .getByLabel(label, { exact: true })
    .selectOption({ label: option });

export async function addBlock(page: Page, kind: RegExp): Promise<void> {
  await page.getByRole('button', { name: 'Add block' }).first().click();
  await dialog(page).getByRole('button', { name: kind }).click();
  await expect(dialog(page)).toBeHidden();
}

export const stage = (page: Page): Locator => page.locator('dialog.nv-stage[open]');

