import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { dialog, expect, signInAs, siteUrl, test } from '../support/site';

/**
 * The organisation's logo, chosen on the first screen of its set-up: a
 * picture of any shape is framed in a square, made small on the device and
 * kept, and is then the mark of every page. With `ORBIT_SHOTS` naming a
 * folder, the square is pictured there at a phone's width and a desk's, in
 * both themes.
 */
const SUPER = 'Morgan Ellery';
const SHOTS = process.env['ORBIT_SHOTS'];
const SIZES = [
  { width: 393, height: 852 },
  { width: 1440, height: 900 },
] as const;

/** A wide picture drawn in the browser: a blue field, a white disc at its left, an amber block at its right. */
async function widePicture(page: Page): Promise<Buffer> {
  const address = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 320;
    const pen = canvas.getContext('2d');
    if (!pen) {
      return '';
    }
    pen.fillStyle = '#1d4ed8';
    pen.fillRect(0, 0, 640, 320);
    pen.fillStyle = '#ffffff';
    pen.beginPath();
    pen.arc(160, 160, 96, 0, Math.PI * 2);
    pen.fill();
    pen.fillStyle = '#f59e0b';
    pen.fillRect(400, 96, 160, 128);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(address.split(',')[1] ?? '', 'base64');
}

async function picture(page: Page, name: string): Promise<void> {
  if (!SHOTS) {
    return;
  }
  mkdirSync(SHOTS, { recursive: true });
  const before = page.viewportSize() ?? { width: 1440, height: 900 };
  for (const size of SIZES) {
    await page.setViewportSize(size);
    for (const theme of ['light', 'dark'] as const) {
      await page.evaluate((chosen) => {
        document.documentElement.setAttribute('data-theme', chosen);
      }, theme);
      await page.screenshot({
        path: join(SHOTS, `${name}-${size.width}-${theme}.png`),
        // The square as it rests, not as it rises or changes theme.
        animations: 'disabled',
      });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${name} at ${size.width} in ${theme}`).toBeLessThanOrEqual(0);
    }
  }
  await page.evaluate(() =>
    document.documentElement.setAttribute('data-theme', 'light'),
  );
  await page.setViewportSize(before);
}

/** The colour at a point of a picture the page shows, as "r,g,b,a". */
const colourAt = (page: Page, selector: string, x: number, y: number) =>
  page.locator(selector).first().evaluate(
    (img, at) => {
      const picture = img as HTMLImageElement;
      const canvas = document.createElement('canvas');
      canvas.width = picture.naturalWidth;
      canvas.height = picture.naturalHeight;
      const pen = canvas.getContext('2d');
      pen?.drawImage(picture, 0, 0);
      const point = pen?.getImageData(
        Math.floor(at.x * canvas.width),
        Math.floor(at.y * canvas.height),
        1,
        1,
      ).data;
      return Array.from(point ?? []).join(',');
    },
    { x, y },
  );

test('a logo is chosen in the set-up, framed in a square, and is then the organisation’s mark', async ({
  page,
}) => {
  await signInAs(page, SUPER);
  await page.goto(siteUrl('admin/setup?step=welcome'));
  const mark = page.getByTestId('logo-mark');
  await expect(page.getByRole('button', { name: 'Add a logo' })).toBeVisible();
  const file = page.getByTestId('logo-file');
  const sheet = dialog(page);

  await test.step('a file that is no picture is refused in a line, and nothing opens', async () => {
    await file.setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not a picture'),
    });
    await expect(page.getByRole('alert')).toHaveText(
      'Choose a PNG, JPEG, WebP or SVG picture',
    );
    await expect(sheet).toHaveCount(0);
    await picture(page, 'setup-refused');
  });

  await test.step('a wide picture opens whole in a square, and can be put away', async () => {
    await file.setInputFiles({
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: await widePicture(page),
    });
    await expect(sheet.getByRole('heading', { name: 'Logo' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(sheet.getByRole('radio', { name: 'Fit' })).toBeChecked();
    await picture(page, 'adjust-fit');
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(mark.locator('img')).toHaveCount(0);
  });

  await test.step('filled, enlarged and moved, the square shows the part that matters', async () => {
    await file.setInputFiles({
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: await widePicture(page),
    });
    await sheet.getByRole('radio', { name: 'Fill' }).click();
    await expect(sheet.getByLabel('Zoom')).toHaveValue('2');
    // Dragged to the right as far as it goes: the picture's left end, the white disc, is in the square.
    const stage = sheet.getByTestId('logo-stage');
    const box = await stage.boundingBox();
    if (!box) {
      throw new Error('the square is not on the page');
    }
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 3, box.y + box.height / 2, {
      steps: 6,
    });
    await page.mouse.up();
    // The keyboard moves it too: back a little, and out again.
    await stage.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowRight');
    await picture(page, 'adjust-fill');
    await sheet.getByRole('button', { name: 'Use logo' }).click();
    await expect(sheet).toHaveCount(0);
  });

  await test.step('the mark is the logo: a square PNG small enough to store, holding what was framed', async () => {
    await expect(page.getByRole('button', { name: 'Change logo' })).toBeVisible();
    const img = mark.locator('img');
    await expect(img).toBeVisible();
    const kept = await img.evaluate((picture: HTMLImageElement) => ({
      width: picture.naturalWidth,
      height: picture.naturalHeight,
      bytes: Math.floor(((picture.src.split(',')[1] ?? '').length * 3) / 4),
      png: picture.src.startsWith('data:image/png;base64,'),
    }));
    expect(kept.png).toBe(true);
    expect(kept.width).toBe(kept.height);
    expect(kept.width).toBeLessThanOrEqual(256);
    expect(kept.bytes).toBeLessThanOrEqual(30_000);
    // The middle of the square is the white disc, its corner the blue field: no margin, no amber block.
    expect(await colourAt(page, '[data-testid="logo-mark"] img', 0.5, 0.5)).toBe(
      '255,255,255,255',
    );
    expect(await colourAt(page, '[data-testid="logo-mark"] img', 0.03, 0.03)).toBe(
      '29,78,216,255',
    );
    expect(await colourAt(page, '[data-testid="logo-mark"] img', 0.97, 0.5)).toBe(
      '29,78,216,255',
    );
    await picture(page, 'setup-with-logo');
  });

  await test.step('pressed again, the same picture is framed again as it was left', async () => {
    await mark.click();
    await expect(sheet.getByLabel('Zoom')).toHaveValue('2');
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    await expect(mark.locator('img')).toBeVisible();
  });

  await test.step('every page of the organisation carries it', async () => {
    await page.getByTestId('setup-leave').click();
    const logos = page
      .locator('app-brand img[src^="data:image/png"]')
      .filter({ visible: true });
    await expect(logos.first()).toBeVisible();
    expect(
      await logos.first().evaluate((img: HTMLImageElement) => img.naturalWidth),
    ).toBeGreaterThan(0);
  });
});

test('a vector logo is drawn as a picture and kept as a PNG, never as markup', async ({
  page,
}) => {
  await signInAs(page, SUPER);
  await page.goto(siteUrl('admin/setup?step=welcome'));
  // It carries a script and a handler: drawn as a picture, neither can run and neither is kept.
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" onload="window.__ran = true">' +
    '<script>window.__ran = true</script>' +
    '<rect width="32" height="32" rx="6" fill="#1d4ed8"/><circle cx="16" cy="16" r="7" fill="#fff"/></svg>';
  await page.getByTestId('logo-file').setInputFiles({
    name: 'mark.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(svg),
  });
  const sheet = dialog(page);
  // A square picture has one shape: there is no Fit or Fill to choose.
  await expect(sheet.getByRole('heading', { name: 'Logo' })).toBeVisible();
  await expect(sheet.getByRole('radio')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Use logo' }).click();

  const img = page.getByTestId('logo-mark').locator('img');
  await expect(img).toBeVisible();
  expect(await img.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
  // Drawn at full size, as sharp as a drawing is.
  expect(await img.evaluate((picture: HTMLImageElement) => picture.naturalWidth)).toBe(256);
  expect(await page.evaluate(() => '__ran' in window)).toBe(false);
});
