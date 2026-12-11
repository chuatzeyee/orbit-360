import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  RUN,
  expect,
  arrive,
  expectClean,
  orgUrl,
  persona,
  platformUrl,
  test,
} from '../support/platform';

/**
 * Registering an organisation, from the front door to its people. With
 * `ORBIT_SHOTS` naming a folder, the front door and the registration page
 * are also pictured there at two widths in both themes.
 */
const SLUG = `harbour-${RUN}`;
const NAME = `Harbour and Quill ${RUN}`;
const FRONT_DOOR = { name: /^(Feedback, all the way round|360 peer review for your organisation)$/ } as const;
const SHOTS = process.env['ORBIT_SHOTS'];
const SIZES = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
] as const;

async function picture(
  page: import('@playwright/test').Page,
  name: string,
): Promise<void> {
  if (!SHOTS) {
    return;
  }
  mkdirSync(SHOTS, { recursive: true });
  for (const size of SIZES) {
    await page.setViewportSize(size);
    for (const theme of ['light', 'dark'] as const) {
      await page.evaluate((chosen) => {
        document.documentElement.setAttribute('data-theme', chosen);
      }, theme);
      await page.screenshot({
        path: join(SHOTS, `${name}-${size.width}-${theme}.png`),
        fullPage: true,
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
  await page.setViewportSize(SIZES[0]);
}

test('a stranger registers an organisation, arrives at its address as its super administrator and adds several people', async ({
  browser,
}) => {
  const founder = await persona(browser, 'founder');
  const { page } = founder;

  await test.step('the front door is Orbit’s alone and offers both ways in', async () => {
    await page.goto(platformUrl());
    await expect(page.getByRole('heading', FRONT_DOOR)).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Continue with Google' }).first(),
    ).toBeVisible();
    await expect(page.locator('body')).not.toContainText(
      /demonstration|invented|choose a person/i,
    );
    await picture(page, 'front-door');
  });

  await test.step('registering is the same sign-in, and leads to the registration page', async () => {
    await page.getByRole('button', { name: 'Register an organisation' }).first().click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Register an organisation' }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/register$/);
  });

  await test.step('the address is suggested from the name, checked, and shown whole', async () => {
    await page.getByLabel('Organisation name').fill(NAME);
    await expect(page.getByLabel('Address')).toHaveValue(
      `harbour-and-quill-${RUN}`,
    );
    await page.getByLabel('Address').fill('admin');
    await expect(page.getByRole('main')).toContainText(
      'This address is kept for Orbit itself',
    );
    await page.getByLabel('Address').fill(SLUG);
    await expect(page.getByRole('main')).toContainText('This address is free');
    await expect(page.locator('.whole .url')).toHaveText(orgUrl(SLUG));
    await picture(page, 'register');
  });

  await test.step('registering leaves for the organisation’s own address, at its people', async () => {
    await page.getByRole('button', { name: 'Register organisation' }).click();
    await expect(
      page.getByRole('main').getByText('Tick the box to agree'),
    ).toBeVisible();
    await page.getByRole('checkbox', { name: /I agree/ }).check();
    await page.getByRole('button', { name: 'Register organisation' }).click();
    await page.waitForURL((url) => url.href.startsWith(orgUrl(SLUG)));
    // On a host of its own the organisation's address is another origin: the tab signs in there once.
    await arrive(page);
    await expect(page).toHaveURL(orgUrl(SLUG, 'admin/users'));
    await expect(
      page.getByRole('heading', { level: 1, name: 'People' }),
    ).toBeVisible();
    // The organisation's name is the one registered, in the header and the title.
    await expect(
      page.locator('app-brand').filter({ visible: true }).first(),
    ).toContainText(NAME);
    await expect(page).toHaveTitle(new RegExp(NAME));
  });

  await test.step('several people are added from a pasted list, a manager among them', async () => {
    await page.getByRole('link', { name: 'Add several' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Add several people' }),
    ).toBeVisible();
    await page
      .getByRole('textbox')
      .first()
      .fill(
        `Ada Fenn\tada-${RUN}@personas.orbit.test\tManager\t\tHead of Design\n` +
          `Bo Lund\tbo-${RUN}@personas.orbit.test\t\tada-${RUN}@personas.orbit.test\tDesigner\n`,
      );
    await page.getByRole('button', { name: 'Add 2 people' }).click();
    await expect(page.getByRole('main')).toContainText('2 people added');
    await expect(
      page.getByRole('button', { name: 'Copy the sign-in link for Bo Lund' }),
    ).toBeVisible();
    await picture(page, 'people-added');
  });

  await test.step('a reload at the organisation’s address keeps the person in it, and the people are listed', async () => {
    await page.goto(orgUrl(SLUG, 'admin/users'));
    const main = page.getByRole('main');
    await expect(main).toContainText('Ada Fenn');
    await expect(main).toContainText('Bo Lund');
  });

  await test.step('the address is taken now, for anybody', async () => {
    const other = await persona(browser, 'second');
    await other.page.goto(platformUrl());
    await other.page
      .getByRole('button', { name: 'Register an organisation' }).first()
      .click();
    await other.page.getByLabel('Address').fill(SLUG);
    await expect(other.page.getByRole('main')).toContainText(
      'Another organisation has this address',
    );
    // An organisation one is not in: its address says so, and shows nothing of it.
    await other.page.goto(orgUrl(SLUG, 'admin/users'));
    await arrive(other.page);
    await expect(
      other.page.getByRole('heading', {
        name: 'You are not in an organisation at this address',
      }),
    ).toBeVisible();
    await expect(other.page.locator('body')).not.toContainText(NAME);
    await expect(other.page.locator('body')).not.toContainText('Ada Fenn');
    expectClean(other);
    await other.context.close();
  });

  expectClean(founder);
  await founder.context.close();
});
