import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  RUN,
  expect,
  arrive,
  chooseLogo,
  expectClean,
  expectLogoInHeader,
  orgUrl,
  persona,
  platformUrl,
  subdomains,
  test,
} from '../support/platform';

/**
 * Registering an organisation, from the front door through its set-up. With
 * `ORBIT_SHOTS` naming a folder, the front door and the registration page
 * are also pictured there at two widths in both themes.
 */
const SLUG = `harbour-${RUN}`;
const NAME = `Harbour and Quill ${RUN}`;
const FRONT_DOOR = { name: /^(Feedback, all the way round|360 peer review for your organisation)$/ } as const;
const SHOTS = process.env['ORBIT_SHOTS'];
const SIZES = [
  { width: 1440, height: 900 },
  { width: 393, height: 852 },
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
        // Each page as it rests, not as it changes theme.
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
  await page.setViewportSize(SIZES[0]);
}

test('a stranger registers an organisation, arrives in its set-up as its super administrator and completes it', async ({
  browser,
}) => {
  // A browser as a new person's is: the guides are on.
  const founder = await persona(browser, 'founder', {}, true);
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

  await test.step('a logo is chosen beside the name, and shown there as it will be kept', async () => {
    // Until one is chosen the mark is the initials of the name typed.
    await expect(page.getByRole('button', { name: 'Add a logo' })).toHaveText('HA');
    await chooseLogo(page);
    await picture(page, 'register-logo');
  });

  await test.step('registering leaves for the organisation’s own address, in its set-up', async () => {
    await page.getByRole('button', { name: 'Register organisation' }).click();
    await expect(
      page.getByRole('main').getByText('Tick the box to accept the terms and the agreement'),
    ).toBeVisible();
    // Nothing is sent until an officer is named and the organisation is declared to be in Singapore.
    await expect(
      page.getByRole('main').getByText('Orbit is offered in Singapore only'),
    ).toBeVisible();
    await page.getByLabel('Data protection officer').fill('Data Protection Officer');
    await page.getByLabel('Officer e-mail').fill('officer@orbit.test');
    await page.getByRole('checkbox', { name: 'This organisation is in Singapore' }).check();
    await page.getByRole('checkbox', { name: /^I accept the terms/ }).check();
    await picture(page, 'register-declared');
    await page.getByRole('button', { name: 'Register organisation' }).click();
    await page.waitForURL((url) => url.href.startsWith(orgUrl(SLUG)));
    // On a host of its own the organisation's address is another origin: the tab signs in there once.
    await arrive(page);
    // A new organisation opens in its set-up, full screen, not among its people.
    await expect(page).toHaveURL(orgUrl(SLUG, 'admin/setup?step=welcome'));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Welcome' }),
    ).toBeVisible();
    // The road ahead is four steps: data protection was settled by registering.
    await expect(page.getByTestId('setup-road').getByRole('listitem')).toHaveText([
      /Structure/,
      /People/,
      /Survey/,
      /Cycle/,
    ]);
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
    // The organisation's name is the one registered, in the set-up and the title.
    await expect(page.getByRole('main')).toContainText(NAME);
    await expect(page).toHaveTitle(new RegExp(NAME));
    // The logo chosen while registering was saved as soon as there was an organisation: its mark is here, and nothing is said.
    const mark = page.getByRole('button', { name: 'Change logo' }).locator('img');
    await expect(mark).toBeVisible();
    expect(
      await mark.evaluate((img: HTMLImageElement) => img.naturalWidth),
    ).toBeGreaterThan(0);
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
    await picture(page, 'setup-1-welcome');
  });

  await test.step('the set-up is walked: three levels of its own named, a person placed in a unit, people pasted, a starter survey, a first cycle', async () => {
    const stage = page.getByRole('main');
    const title = (name: string) =>
      page.getByRole('heading', { level: 1, name });
    const carryOn = page.getByTestId('setup-continue');

    await page.getByTestId('setup-start').click();

    // The organisation says how it is structured, in its own words: nothing is assumed.
    await expect(title('Your structure')).toBeVisible();
    await expect(stage.getByTestId('level-1')).toHaveCount(0);
    await stage.getByRole('button', { name: 'Two levels' }).click();
    await stage.getByTestId('level-1').getByLabel('Name').fill('Studio');
    await expect(stage.getByTestId('level-1').getByLabel('Plural')).toHaveValue('Studios');
    await expect(stage.getByTestId('level-2').getByLabel('Name')).toHaveValue('Team');
    // A third level is added and named where it lands; the drawing names all three.
    await stage.getByRole('button', { name: 'Add level' }).click();
    await expect(stage.getByTestId('level-3').getByLabel('Name')).toBeFocused();
    await page.keyboard.type('Crew');
    await expect(stage.locator('app-structure-diagram')).toContainText('Crew');
    await expect(stage.getByRole('status').filter({ hasText: '3 of 3' })).toHaveCount(1);
    await picture(page, 'setup-2-structure');
    await carryOn.click();

    await expect(title('Your people')).toBeVisible();
    // The founder alone is nobody to review: the step can be passed over, not continued.
    await expect(carryOn).toHaveCount(0);
    // A first Studio is made in passing, and a person placed in it.
    // Three levels: the field is named in a word, not by a list of every level.
    const where = stage.getByLabel('Structure', { exact: true });
    await where.selectOption({ label: 'New Studio' });
    await stage.getByLabel('New Studio').fill('North');
    await stage.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(where.locator('option:checked')).toHaveText('North');
    await stage.getByLabel('Name', { exact: true }).fill('Cy Marsh');
    await stage.getByLabel(/address$/).fill(`cy-${RUN}@personas.orbit.test`);
    await stage.getByRole('button', { name: 'Add person' }).click();
    await expect(page.getByTestId('setup-people-count')).toContainText('Cy Marsh');
    await page.getByRole('radio', { name: 'Paste several' }).click();
    await stage
      .getByLabel('One person a line')
      .fill(
        `Ada Fenn, ada-${RUN}@personas.orbit.test\n` +
          `Bo Lund, bo-${RUN}@personas.orbit.test\n`,
      );
    await stage.getByRole('button', { name: 'Add 2 people' }).click();
    await expect(page.getByTestId('setup-people-count')).toContainText('4 people');
    await picture(page, 'setup-3-people');
    await carryOn.click();

    await expect(title('First survey')).toBeVisible();
    await picture(page, 'setup-4-survey');
    // The page before has left: the card is pressed once this one has come to rest.
    await expect(page.locator('.scene.ghost')).toHaveCount(0);
    await stage.getByRole('radio', { name: /^Working together/ }).check({ force: true });
    await carryOn.click();

    await expect(title('First cycle')).toBeVisible();
    await expect(stage.getByLabel('Name')).toHaveValue('First review');
    await stage.getByRole('radio', { name: 'Development' }).click();
    await picture(page, 'setup-5-cycle');
    await carryOn.click();

    await expect(title('All set')).toBeVisible();
    // The last screen leads on to the cycle that was made; Home is the other way out.
    await expect(page.getByTestId('setup-open')).toHaveText(/Open First review/);
    await picture(page, 'setup-6-finish');
    // Back is the step before, not the registration form.
    await page.goBack();
    await expect(title('First cycle')).toBeVisible();
    await page.goForward();
    await expect(title('All set')).toBeVisible();
    await page.getByTestId('setup-home').click();
    await expect(page).toHaveURL(orgUrl(SLUG, 'admin'));
    // Everything that had to be done is done: Home lists no set-up.
    await expect(page.getByRole('main')).toContainText('First review');
    await expect(page.getByTestId('setup-checklist')).toHaveCount(0);
    // The header of the organisation's pages carries the logo it registered with.
    await expectLogoInHeader(page);
    await picture(page, 'setup-7-home');
  });

  await test.step('the set-up can be left and come back to, and opens where there is something to do', async () => {
    await page.goto(orgUrl(SLUG, 'admin/setup'));
    // Nothing is left: the end is shown.
    await expect(
      page.getByRole('heading', { level: 1, name: 'All set' }),
    ).toBeVisible();
    await page.getByTestId('setup-leave').click();
    await expect(page).toHaveURL(orgUrl(SLUG, 'admin'));
  });

  await test.step('a reload at the organisation’s address keeps the person in it, and the people are listed', async () => {
    await page.goto(orgUrl(SLUG, 'admin/users'));
    const main = page.getByRole('main');
    await expect(main).toContainText('Ada Fenn');
    await expect(main).toContainText('Bo Lund');
    // The words chosen in the set-up are the ones the pages use.
    await expect(main.getByLabel('Studio')).toBeVisible();
    await expect(main).not.toContainText('Division');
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

test('a logo that cannot be saved does not stop the registration, and the set-up says so', async ({
  browser,
}) => {
  const founder = await persona(browser, 'logoless', {}, true);
  const { page } = founder;
  const slug = `quay-${RUN}`;
  // The platform fails the logo, and only the logo.
  let asked = 0;
  const theLogo = (url: URL): boolean =>
    url.pathname.endsWith('/rpc/save_workspace_logo');
  await founder.context.route(
    theLogo,
    (route) => {
      asked += 1;
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'unavailable' }),
      });
    },
  );

  await page.goto(platformUrl());
  await page.getByRole('button', { name: 'Register an organisation' }).first().click();
  await page.getByLabel('Organisation name').fill(`Quay and Lantern ${RUN}`);
  await page.getByLabel('Address').fill(slug);
  await expect(page.getByRole('main')).toContainText('This address is free');
  await chooseLogo(page);
  await page.getByLabel('Data protection officer').fill('Data Protection Officer');
  await page.getByLabel('Officer e-mail').fill('officer@orbit.test');
  await page.getByRole('checkbox', { name: 'This organisation is in Singapore' }).check();
  await page.getByRole('checkbox', { name: /^I accept the terms/ }).check();
  await page.getByRole('button', { name: 'Register organisation' }).click();

  // The organisation exists and its set-up opens, as it does with no logo at all.
  await page.waitForURL((url) => url.href.startsWith(orgUrl(slug)));
  await arrive(page);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Welcome' }),
  ).toBeVisible();
  // Asked once, never again.
  expect(asked).toBe(1);
  await expect(page.getByRole('button', { name: 'Add a logo' })).toBeVisible();
  if (!subdomains()) {
    // Said in one line where the logo is chosen again. (A second site's sign-in drops the note; the mark still asks.)
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'The logo was not saved. Choose it again',
    );
    await picture(page, 'setup-logo-unsaved');
  }

  // Chosen again once the platform answers, it is kept and the line goes.
  await founder.context.unroute(theLogo);
  await chooseLogo(page);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  await page.getByTestId('setup-leave').click();
  await expectLogoInHeader(page);

  expectClean(founder);
  await founder.context.close();
});
