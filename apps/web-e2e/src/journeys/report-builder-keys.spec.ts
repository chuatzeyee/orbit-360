import {
  dialog,
  expect,
  openFromMenu,
  signInAs,
  storedState,
  test,
} from '../support/site';
import { blockOn, pages, sheet } from '../support/builder';

/**
 * The builder by the keyboard alone: a design from Reel is published as it
 * came, then a block is added, moved, resized, removed and put back by keys.
 */

const SHOTS = process.env['BUILDER_SHOTS'] ?? '';

test('the builder is worked by the keyboard alone, and a design from Reel is published as it came', async ({
  page,
}) => {
  await signInAs(page, 'Morgan Ellery');
  await openFromMenu(page, 'Report templates');
  await page.getByRole('button', { name: 'New template' }).first().click();
  const open = dialog(page);
  await expect(open.getByRole('radio', { name: /^Reel/ })).toBeChecked();
  await open.getByLabel('Name', { exact: true }).fill('Reel of our own');
  await page.keyboard.press('Enter');
  await open.getByRole('button', { name: 'Create template' }).click();
  await expect(page.getByLabel('Name of the template')).toHaveValue(
    'Reel of our own',
  );
  // A design for any survey is drawn at once with sample results.
  await expect(sheet(page)).toContainText('Example reviewee');
  await expect(pages(page).getByRole('listitem')).toHaveCount(7);

  await test.step('never edited, it publishes with nothing to put right', async () => {
    await expect(page.getByText('Nothing to put right')).toBeVisible();
    await page.getByRole('button', { name: 'Publish' }).focus();
    await page.keyboard.press('Enter');
    await dialog(page)
      .getByRole('button', { name: 'Publish version 1' })
      .focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('status').filter({ hasText: 'Version 1 is published' }),
    ).toBeVisible();
    // What was published is Reel's own design, to the letter; a copy starts
    // with no copyright line of its own, which is all the server adds.
    interface Stored {
      readonly reportTemplates: readonly { id: string; name: string }[];
      readonly reportTemplateVersions: readonly {
        templateId: string;
        definition: unknown;
      }[];
    }
    const publishedOf = async (name: string): Promise<string> => {
      const stored = await storedState<Stored>(page);
      const template = stored.reportTemplates.find((t) => t.name === name);
      const version = stored.reportTemplateVersions.find(
        (v) => v.templateId === template?.id,
      );
      return version
        ? JSON.stringify(version.definition).replace(',"copyrightLine":null', '')
        : `no ${name}`;
    };
    await expect.poll(() => publishedOf('Reel of our own')).toBe(
      await publishedOf('Reel'),
    );
    expect(await publishedOf('Reel')).toContain('"schemaVersion":2');
  });

  await test.step('a new draft: a block is added, moved, resized and put back by keys', async () => {
    await page.getByRole('button', { name: 'Start a new draft' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Publish' })).toBeVisible();
    await pages(page).getByRole('button', { name: /^Page 7,/ }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Add block' }).first().focus();
    await page.keyboard.press('Enter');
    await page.keyboard.type('separ');
    await dialog(page).getByRole('button', { name: /^Separator/ }).focus();
    await page.keyboard.press('Enter');
    const block = blockOn(page, /^Separator/);
    await expect(block).toHaveAccessibleName(/columns 1 to 12/);
    await block.focus();
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(block).toHaveAccessibleName(/columns 1 to 10/);
    await page.keyboard.press('ArrowRight');
    await expect(block).toHaveAccessibleName(/columns 2 to 11/);
    await expect(
      page.getByText('Unsaved changes', { exact: true }),
    ).toBeVisible();

    // Undo twice, redo once: each press of a key is one step back.
    await page.keyboard.press('ControlOrMeta+z');
    await expect(block).toHaveAccessibleName(/columns 1 to 10/);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(block).toHaveAccessibleName(/columns 1 to 11/);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(block).toHaveAccessibleName(/columns 1 to 10/);

    await page.keyboard.press('ControlOrMeta+s');
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();

    // Delete by key: said, and focus goes to a neighbouring block, never to the top of the window.
    await block.focus();
    await page.keyboard.press('Delete');
    await expect(block).toHaveCount(0);
    await expect(
      page.getByRole('status').filter({ hasText: 'Separator removed' }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.activeElement?.closest('app-canvas') !== null,
      ),
    ).toBe(true);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(block).toBeVisible();
  });

  await test.step('the list of blocks is worked by keys: Enter adds the first found, Escape closes', async () => {
    await page.getByRole('button', { name: 'Add block' }).first().click();
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await page.getByRole('button', { name: 'Add block' }).first().click();
    await page.keyboard.type('empty room');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeHidden();
    await expect(blockOn(page, /^Space/)).toBeVisible();
  });

  await test.step('a narrow window shows the design read only', async () => {
    await page.setViewportSize({ width: 860, height: 800 });
    await expect(
      page.getByRole('heading', { name: 'The builder needs a wider screen' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add block' })).toBeHidden();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/j-narrow.png` });
  });
});
