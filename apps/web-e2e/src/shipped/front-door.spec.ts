import {
  LANDING,
  SHEET,
  expect,
  inOrganisation,
  siteUrl,
  test,
} from '../support/site';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The Data Protection Officer the shipped pages carry, for when the platform names none. */
const BUILT_OFFICER = (
  JSON.parse(
    readFileSync(
      join(__dirname, '../../../web/public/platform.config.json'),
      'utf8',
    ),
  ) as { operatorContact: { name: string; email: string } }
).operatorContact;

/**
 * The site as it ships, beyond the smoke: Google sign-in is not yet offered,
 * so every page of an account or of an organisation leads to the front door,
 * the page asks nobody anything (the fixture fails on any request that
 * leaves the site), and it fits a telephone.
 */

test('every page that needs an account leads to the front door, old addresses too', async ({
  page,
}) => {
  for (const path of [
    'organisations',
    'invitations',
    'welcome',
    'workspaces',
    'workspaces/new',
    'reports',
    'o/some-organisation/reports',
  ]) {
    await page.goto(siteUrl(path));
    await expect(
      page.getByRole('heading', inOrganisation(path) ? SHEET : LANDING),
      path,
    ).toBeVisible();
  }
  // No address of a demonstration is a page any more.
  await page.goto(siteUrl('demo/people'));
  await expect(
    page.getByRole('heading', { level: 1, name: 'Page not found' }),
  ).toBeVisible();
  // So does the callback, when nobody began a sign-in: no code is sent anywhere.
  await page.goto(siteUrl('auth/callback/?code=made-up'));
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  // Nothing of an earlier build's demonstration is read from the browser.
  await page.evaluate(() =>
    localStorage.setItem('orbit360.demo.v2.state', '{"state":{"users":[]}}'),
  );
  await page.goto(siteUrl());
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
});

test('Orbit’s own two documents can be read by anybody, and speak of organisations', async ({
  page,
}) => {
  for (const name of ['Orbit privacy', 'Orbit terms']) {
    await page.goto(siteUrl());
    await page.getByRole('contentinfo').getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.getByRole('main')).toContainText('organisation');
    await expect(page.getByRole('main')).not.toContainText(
      /workspace|demonstration/i,
    );
  }
});

for (const [said, operatorContact, words] of [
  ['the Data Protection Officer the platform names', { name: 'The operator', email: 'operator@orbit.test' }, /Data Protection Officer\s*The operator,\s*operator@orbit\.test/],
  ['the Data Protection Officer the pages carry where the platform names none', null, `${BUILT_OFFICER.name}, ${BUILT_OFFICER.email}`],
] as const) {
  test(`the privacy page shows ${said}, and says how Orbit handles personal data`, async ({
    page,
  }) => {
    await page.route('**/rpc/platform_status', (route) =>
      route.fulfill({
        json: {
          open: true,
          readOnly: false,
          preview: true,
          full: false,
          notice: null,
          singaporeOnly: true,
          operatorContact,
        },
      }),
    );
    await page.goto(siteUrl());
    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Orbit privacy' })
      .click();
    await expect(page.getByTestId('operator-contact')).toContainText(words);
    await expect(page.getByRole('main')).toContainText('Singapore only');
    await expect(page.getByRole('main')).toContainText(
      'Orbit handles personal data in accordance with the Personal Data Protection Act 2012 (PDPA)',
    );
    for (const obligation of ['Consent', 'Transfer', 'Data breach notification', 'Accountability']) {
      await expect(page.getByRole('heading', { level: 2, name: obligation, exact: true })).toBeVisible();
    }
  });
}

test('the front door fits a telephone, and a look chosen before there was one look is forgotten', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(siteUrl());
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  const paper = (): Promise<string> =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const plain = await paper();
  await page.evaluate(() =>
    localStorage.setItem('orbit360.look', 'instrument'),
  );
  await page.reload();
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  expect(await paper()).toBe(plain);
  expect(await page.evaluate(() => localStorage.getItem('orbit360.look'))).toBe(
    null,
  );
  await expect(page.locator('html')).not.toHaveAttribute('data-look');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

const TITLES = [
  'Feedback, all the way round',
  'Four views of one person',
  'Too few answers, nothing shown',
  'A report that moves',
  'Design the report yourself',
  'An address of your own',
  'Why choose Orbit',
  'Ready when your people are',
] as const;

test('the front door says what Orbit does in eight sections, each of which arrives as it is reached', async ({
  page,
}) => {
  await page.goto(siteUrl());
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  await expect(page).toHaveTitle(/Orbit/);
  const regions = page.locator('.lp-s');
  await expect(regions).toHaveCount(TITLES.length);
  for (const [at, name] of TITLES.entries()) {
    const heading = page.getByRole('heading', { name, exact: true });
    await heading.scrollIntoViewIfNeeded();
    await expect(heading).toBeVisible();
    await expect(regions.nth(at)).toHaveAccessibleName(name);
    // Once reached, nothing of the section is left waiting out of sight.
    await expect(regions.nth(at)).not.toHaveClass(/lp-armed/);
  }
  // A few pages of the example report turn under the report's words, and say that they are an example.
  const example = page.locator('.lp-report app-lp-mini');
  await example.scrollIntoViewIfNeeded();
  await expect(example).toContainText('How others rated: 3.2 out of 5.');
  await expect(example).toContainText('Not shown');
  const first = example.locator('.lp-mini__page').first();
  await expect(first).toHaveClass(/is-on/);
  await expect(first).not.toHaveClass(/is-on/, { timeout: 9000 });
  // They can be held still.
  await example.getByRole('button', { name: 'Pause' }).click();
  const held = await example.locator('.lp-mini__page.is-on').getAttribute('data-page');
  await page.waitForTimeout(5200);
  await expect(example.locator('.lp-mini__page.is-on')).toHaveAttribute(
    'data-page',
    held ?? '',
  );
  await expect(page.getByRole('main')).toContainText('Example data');
});

test('the example report plays on the real stage from the keyboard, and gives focus back to its button', async ({
  page,
}) => {
  await page.goto(siteUrl());
  const play = page
    .getByRole('button', { name: 'Play the example report' })
    .first();
  await play.focus();
  await page.keyboard.press('Enter');
  const stage = page.getByRole('dialog', { name: 'Report of Example reviewee' });
  await expect(stage).toBeVisible();
  await expect(stage).toContainText('Example reviewee');
  await page.keyboard.press('ArrowRight');
  await expect(stage).toContainText('How to read this');
  await page.keyboard.press('Escape');
  await expect(stage).toBeHidden();
  await expect(play).toBeFocused();
});

for (const theme of ['light', 'dark'] as const) {
  test(`the front door fits a telephone from top to bottom in the ${theme} theme, with a ring on every control`, async ({
    page,
  }) => {
    await page.addInitScript(
      (chosen) => localStorage.setItem('orbit360.theme', chosen),
      theme,
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(siteUrl());
    await expect(page.getByRole('heading', LANDING)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    for (const section of await page.locator('.lp-s').all()) {
      await section.scrollIntoViewIfNeeded();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
    // Every control of the page shows where the keyboard is.
    const controls = page.locator('.lp button:not([disabled]), .lp a[href]');
    for (const control of await controls.all()) {
      await control.focus();
      const ring = await control.evaluate((el) => {
        const style = getComputedStyle(el);
        return `${style.outlineStyle} ${parseFloat(style.outlineWidth)}`;
      });
      expect(ring, await control.innerText()).toMatch(/^solid [2-9]/);
    }
  });
}

test('with reduced motion every word of the front door stands at once and nothing moves', async ({
  browser,
}) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(siteUrl());
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  await expect(page.locator('.lp-armed')).toHaveCount(0);
  const hidden = await page.evaluate(
    () =>
      Array.from(document.querySelectorAll('.lp [data-in]')).filter(
        (el) => getComputedStyle(el).opacity === '0',
      ).length,
  );
  expect(hidden).toBe(0);
  await page.mouse.wheel(0, 2400);
  await expect(
    page.getByRole('heading', { name: TITLES[2], exact: true }),
  ).toBeVisible();
  const running = await page.evaluate(
    () =>
      document.getAnimations().filter((one) => one.playState === 'running')
        .length,
  );
  expect(running).toBe(0);
  await context.close();
});

test('the ways in follow the reader down the page on a bar, and are out of reach while the hero shows them', async ({
  page,
}) => {
  await page.goto(siteUrl());
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  const bar = page.locator('.lp-bar');
  await expect(bar).toBeHidden();
  await page
    .getByRole('heading', { name: TITLES[4], exact: true })
    .scrollIntoViewIfNeeded();
  await expect(bar).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await expect(
    bar.getByRole('button', { name: 'Register an organisation' }),
  ).toBeVisible();
  // Its name goes back to the top, where the keyboard is put at the title.
  await bar.getByRole('button', { name: 'Orbit' }).click();
  await expect(page.getByRole('heading', LANDING)).toBeFocused();
  await expect(bar).toBeHidden();
});

test('the front door prints whole, straight after it is opened', async ({
  page,
}) => {
  await page.goto(siteUrl());
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  // The first screen's own entrance has played; nothing below it has been reached.
  await expect(page.locator('.lp-hero__go')).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(page.locator('.lp-armed')).toHaveCount(7);
  await page.emulateMedia({ media: 'print' });
  const unseen = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('.lp-s [data-in]'))
      .filter((el) => getComputedStyle(el).opacity === '0')
      .map((el) => el.textContent?.trim().slice(0, 40)),
  );
  expect(unseen).toEqual([]);
  const fields = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.lp-s > .lp-field')).filter(
      (el) => getComputedStyle(el).visibility !== 'visible',
    ).length,
  );
  expect(fields).toBe(0);
  await expect(page.locator('.lp-bar')).toBeHidden();
});

test('a control the keyboard reaches in a section not yet entered is seen at once', async ({
  page,
}) => {
  await page.goto(siteUrl());
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  const report = page.locator('.lp-report');
  await expect(report).toHaveClass(/lp-armed/);
  /** How much of a control is seen: the opacity of it and of everything it stands in. */
  const seen = (control: ReturnType<typeof page.locator>): Promise<number> =>
    control.evaluate((el) => {
      let opacity = 1;
      for (let at: Element | null = el; at; at = at.parentElement) {
        opacity *= Number(getComputedStyle(at).opacity);
      }
      return opacity;
    });
  for (const section of ['.lp-report', '.lp-builder', '.lp-closing']) {
    const control = page.locator(`${section} button`).first();
    await control.focus();
    await expect(control).toBeFocused();
    expect(await seen(control), section).toBe(1);
    await expect(page.locator(section)).not.toHaveClass(/lp-armed/);
  }
});

test('the display face is asked for where the build carries it, and nothing is asked for where it does not', async ({
  page,
}) => {
  const asked: { url: string; status: number }[] = [];
  page.on('response', (response) => {
    if (/canela/i.test(response.url())) {
      asked.push({ url: response.url(), status: response.status() });
    }
  });
  await page.goto(siteUrl());
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  const carried = await page.evaluate(
    () => document.querySelector('link[href*="canela.css"]') !== null,
  );
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  const drawn = await page.evaluate(() => document.fonts.check('400 48px Canela'));
  if (carried) {
    // The sheet, and the cuts the first screen sets.
    expect(asked.some(({ url }) => url.endsWith('canela.css'))).toBe(true);
    expect(asked.filter(({ url }) => url.endsWith('.woff2')).length).toBeGreaterThan(0);
    expect(asked.filter(({ status }) => status >= 400)).toEqual([]);
    expect(
      await page.evaluate(() => {
        let loaded = false;
        document.fonts.forEach((face) => {
          loaded ||= /Canela/.test(face.family) && face.status === 'loaded';
        });
        return loaded;
      }),
    ).toBe(true);
  } else {
    // No file, no link, no request: the title falls back to the face the repository holds.
    expect(asked).toEqual([]);
    expect(
      await page.evaluate(() => {
        let declared = false;
        document.fonts.forEach((face) => {
          declared ||= /Canela/.test(face.family);
        });
        return declared;
      }),
    ).toBe(false);
    expect(drawn).toBe(true);
  }
});

test('the short door at an organisation’s address leads to the whole account of Orbit', async ({
  page,
}) => {
  await page.goto(siteUrl('o/some-organisation/'));
  await expect(page.getByRole('heading', SHEET)).toBeVisible();
  await expect(page.locator('.lp-s')).toHaveCount(1);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole('link', { name: 'What Orbit is' }).click();
  await expect(page.getByRole('heading', LANDING)).toBeVisible();
  await expect(page.locator('.lp-s')).toHaveCount(TITLES.length);
});
