import type { Page } from '@playwright/test';
import {
  dialog,
  expect,
  openFromMenu,
  signInAs,
  test,
} from '../support/site';
import {
  addBlock,
  blockOn,
  canvas,
  inspector,
  pages,
  pick,
  sheet,
  stage,
  tab,
} from '../support/builder';

/**
 * The report builder, from nothing to a report a person reads: the super
 * administrator makes a design from Blank for one questionnaire, builds its
 * pages, previews it on the stage, publishes it and chooses it for a closed
 * cycle; a reviewee whose peers are too few then reads it, in the web view
 * and in Neue, with that group not shown anywhere.
 */

const NAME = 'Team report in motion';
const CYCLE = 'Spring feedback round';
const REVIEWEE = 'Mei Tanaka-Wells';
const SHOTS = process.env['BUILDER_SHOTS'] ?? '';

async function shot(page: Page, name: string): Promise<void> {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

test('a design is built from Blank, previewed, published, bound and read with a group not shown', async ({
  page,
}) => {
  await test.step('the super administrator starts a design from Blank for one survey', async () => {
    await signInAs(page, 'Morgan Ellery');
    await openFromMenu(page, 'Report templates');
    await page.getByRole('button', { name: 'New template' }).first().click();
    const open = dialog(page);
    await open.getByRole('radio', { name: /^Blank/ }).check({ force: true });
    await open.getByLabel('Name', { exact: true }).fill(NAME);
    await open
      .getByLabel('For', { exact: true })
      .selectOption({ label: 'Working together' });
    await open.getByRole('button', { name: 'Create template' }).click();
    await expect(page.getByLabel('Name of the template')).toHaveValue(NAME);
    await expect(pages(page).getByRole('listitem')).toHaveCount(2);
  });

  await test.step('results to draw with are asked for, a person of a closed cycle', async () => {
    await page.getByRole('button', { name: 'Choose results' }).first().click();
    await dialog(page).getByLabel('Cycle').selectOption({ label: CYCLE });
    await dialog(page).getByLabel('Person').selectOption({ label: REVIEWEE });
    await dialog(page)
      .getByRole('button', { name: 'Use these results' })
      .click();
    await expect(sheet(page)).toContainText(REVIEWEE);
  });

  await test.step('two pages are added, and the second stands on a deep field', async () => {
    await page.getByRole('button', { name: 'Add page' }).click();
    await page.getByRole('button', { name: 'Add page' }).click();
    await expect(pages(page).getByRole('listitem')).toHaveCount(4);
    await pages(page).getByRole('button', { name: /^Page 2,/ }).click();
    await inspector(page).getByLabel('Name of the page').fill('Communication');
    await tab(page, 'Look').click();
    await inspector(page).getByRole('radio', { name: 'Deep' }).click();
    await expect(sheet(page).locator('section')).toHaveAttribute(
      'data-field',
      'ink',
    );
  });

  await test.step('a heading and words with a field of the report', async () => {
    await addBlock(page, /^Heading/);
    await inspector(page)
      .getByLabel('Words', { exact: true })
      .fill('How you communicate');
    await expect(sheet(page)).toContainText('How you communicate');
    await addBlock(page, /^Text/);
    const words = inspector(page).getByRole('textbox', {
      name: 'Text of the block',
    });
    await words.click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('What people said about ');
    await inspector(page)
      .getByLabel('Insert a field')
      .selectOption({ label: 'Name of the person' });
    await expect(sheet(page)).toContainText(
      `What people said about ${REVIEWEE}`,
    );
  });

  await test.step('a table of one section, its questions by rater group, with the average', async () => {
    await addBlock(page, /^Table/);
    await tab(page, 'Query').click();
    await pick(page, 'Show', 'Average');
    await pick(page, 'For', 'Questions');
    await pick(page, 'Of', 'Communication');
    await pick(page, 'Across', 'Each rater group');
    const table = sheet(page).locator('table');
    await expect(table.locator('thead')).toContainText('Self');
    await expect(table.locator('thead')).toContainText('Peers');
    await expect(table.locator('tbody')).toContainText('Not shown');
    await shot(page, 'j-table');
  });

  await test.step('a bar figure of the sections, self against others, then a separator', async () => {
    await pages(page).getByRole('button', { name: /^Page 3,/ }).click();
    await addBlock(page, /^Figure/);
    await tab(page, 'Look').click();
    await pick(page, 'Type', 'Bars');
    await tab(page, 'Query').click();
    await pick(page, 'For', 'Sections');
    await pick(page, 'Across', 'Self against others');
    await expect(blockOn(page, /^Figure/)).toBeVisible();
    await addBlock(page, /^Separator/);
    await expect(blockOn(page, /^Separator/)).toBeVisible();
    await shot(page, 'j-figure');
  });

  await test.step('a block is placed by the Column field, by one press, and by dragging its edge', async () => {
    const block = blockOn(page, /^Separator/);
    await block.click();
    const column = inspector(page).getByLabel('Column', { exact: true });
    // A column that leaves no room for the width narrows the block to fit.
    await column.fill('8');
    await column.blur();
    await expect(block).toHaveAccessibleName(/columns 8 to 12/);
    await expect(column).toHaveValue('8');
    await inspector(page).getByRole('button', { name: 'Left half' }).click();
    await expect(block).toHaveAccessibleName(/columns 1 to 6/);
    // The end edge, dragged to the right edge of the sheet: twelve columns again.
    const edge = canvas(page).locator('.edge.end').first();
    const from = await edge.boundingBox();
    const whole = await sheet(page).boundingBox();
    if (!from || !whole) throw new Error('no edge to drag');
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(whole.x + whole.width - 4, from.y + 2, { steps: 8 });
    await page.mouse.up();
    await expect(block).toHaveAccessibleName(/columns 1 to 12/);
  });

  await test.step('a table of rows with bars, and a ring of the pages on the first page', async () => {
    await addBlock(page, /^Table/);
    await tab(page, 'Look').click();
    await pick(page, 'Style', 'Rows with bars');
    await tab(page, 'Query').click();
    await pick(page, 'For', 'Questions');
    await pick(page, 'Across', 'Each rater group');
    await pages(page).getByRole('button', { name: /^Page 1,/ }).click();
    await addBlock(page, /^Ring of pages/);
    await expect(blockOn(page, /^Ring of pages/)).toBeVisible();
    await pages(page).getByRole('button', { name: /^Page 3,/ }).click();
  });

  await test.step('entrances and their order are set, and one is played', async () => {
    await blockOn(page, /^Figure/).click();
    await tab(page, 'Motion').click();
    await pick(page, 'Comes on by', 'Grow');
    await inspector(page).getByLabel('Step').fill('2');
    await inspector(page).getByLabel('Step').blur();
    await inspector(page)
      .getByRole('button', { name: 'Play this entrance' })
      .click();
    await blockOn(page, /^Separator/).click();
    await tab(page, 'Motion').click();
    await pick(page, 'Comes on by', 'Draw');
    await shot(page, 'j-motion');
  });

  await test.step('a page is moved by the keyboard and by its buttons', async () => {
    const third = pages(page).getByRole('button', { name: /^Page 3,/ });
    await third.focus();
    await page.keyboard.press('Alt+ArrowUp');
    await expect(
      pages(page).getByRole('button', { name: /^Page 2,/ }),
    ).toHaveAttribute('aria-current', 'true');
    await pages(page).getByRole('button', { name: 'Move down' }).click();
    await expect(
      pages(page).getByRole('button', { name: /^Page 3,/ }),
    ).toHaveAttribute('aria-current', 'true');
    await expect(
      pages(page).getByRole('button', { name: /^Page 2,/ }),
    ).toContainText('Communication');
  });

  await test.step('an edit is undone and done again', async () => {
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(
      pages(page).getByRole('button', { name: /^Page 2,/ }),
    ).not.toContainText('Communication');
    await page.getByRole('button', { name: 'Redo' }).click();
    await expect(
      pages(page).getByRole('button', { name: /^Page 2,/ }),
    ).toContainText('Communication');
  });

  await test.step('the design plays on the stage with these results', async () => {
    await page.getByRole('button', { name: 'Preview' }).click();
    await expect(stage(page)).toBeVisible();
    await expect(stage(page)).toContainText(REVIEWEE);
    await page.keyboard.press('ArrowRight');
    await expect(stage(page)).toContainText('How you communicate');
    await shot(page, 'j-preview');
    await page.keyboard.press('Escape');
    await expect(stage(page)).toHaveCount(0);
  });

  await test.step('it is published as version 1', async () => {
    await page.getByRole('button', { name: 'Publish' }).click();
    await shot(page, 'j-publish');
    await dialog(page)
      .getByRole('button', { name: 'Publish version 1' })
      .click();
    await expect(page.getByRole('status').filter({ hasText: 'Version 1 is published' })).toBeVisible();
    await expect(page.getByText('Read only')).toBeVisible();
    await shot(page, 'j-published');
  });

  await test.step('the closed cycle is given the design, and its results are computed again', async () => {
    await page.getByRole('link', { name: 'Back to Report templates' }).click();
    await openFromMenu(page, 'Cycles');
    await page.getByRole('link', { name: new RegExp(CYCLE) }).first().click();
    await page.getByRole('button', { name: 'Change template' }).click();
    const open = dialog(page);
    await open.getByLabel('Template').selectOption({ label: NAME });
    await expect(open.getByLabel('Version')).toContainText('Version 1');
    await open.getByRole('button', { name: 'Change template' }).click();
    await expect(open).toBeHidden();
    await expect(
      page.getByText(`built with ${NAME}, version 1`),
    ).toBeVisible();
  });

  await test.step('the reviewee reads it in the web view, her peers not shown', async () => {
    await signInAs(page, REVIEWEE);
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: /^(My reports|Reports)$/ })
      .click();
    await page
      .locator('article')
      .filter({ hasText: CYCLE })
      .getByRole('link', { name: 'Open report' })
      .click();
    const main = page.getByRole('main');
    await expect(main).toContainText('How you communicate');
    await expect(main).toContainText(`What people said about ${REVIEWEE}`);
    await expect(main).toContainText(`Built with ${NAME}, version 1`);
    // Four questions, two groups too small to show: eight cells, each said to be not shown.
    const held = main.locator('table td[data-state="held"]');
    await expect(held).toHaveCount(8);
    for (const cell of await held.all()) {
      await expect(cell).toHaveText('Not shown');
    }
    await expect(main).toContainText(
      'Fewer than three peers responded, so nothing from this group is shown.',
    );
    // Rows with bars: the track of every line a group has is a track, never a mark alone.
    const tracks = main.locator('.dv-q__lines .nv-bar');
    await expect(tracks.first()).toBeVisible();
    for (const track of await tracks.all()) {
      expect((await track.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(160);
    }
    await expect(
      main.getByRole('button', { name: 'Print or save as PDF' }),
    ).toBeVisible();
    await shot(page, 'j-web');
  });

  await test.step('and in Neue, where the same cells are not shown', async () => {
    await page
      .getByRole('radiogroup', { name: 'Report view' })
      .getByRole('radio', { name: 'Neue' })
      .click();
    await expect(stage(page)).toContainText(REVIEWEE);
    // The ring of the pages on the cover: once its entrance has ended, every tick stands on the ring.
    const strays = (): Promise<number> =>
      page.evaluate(() => {
        const ring = document
          .querySelector('dialog.nv-stage[open] .nv-ring')
          ?.getBoundingClientRect();
        const ticks = Array.from(
          document.querySelectorAll('dialog.nv-stage[open] .nv-ring__t'),
        );
        if (!ring || ticks.length === 0) return -1;
        const reach = ring.width * 0.25;
        return ticks.filter((tick) => {
          const box = tick.getBoundingClientRect();
          const x = box.left + box.width / 2;
          const y = box.top + box.height / 2;
          return (
            tick.getAnimations().some((a) => a.playState === 'running') ||
            x < ring.left - reach ||
            x > ring.right + reach ||
            y < ring.top - reach ||
            y > ring.bottom + reach
          );
        }).length;
      });
    await expect.poll(strays, { timeout: 15_000 }).toBe(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(strays, { timeout: 15_000 }).toBe(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.keyboard.press('ArrowRight');
    const table = stage(page).locator('table');
    await expect(table).toContainText('Explains things clearly');
    await expect(table.locator('td[data-state="held"]')).toHaveCount(8);
    await expect(table.locator('td[data-state="released"]')).toHaveCount(8);
    await shot(page, 'j-neue');
  });
});
