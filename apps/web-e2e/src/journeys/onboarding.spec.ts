import { ONBOARDING_KEY, expect, siteUrl, signInAs, test } from '../support/site';

/**
 * The first steps: the set-up an administrator walks, the list of it on Home,
 * a member's one-screen welcome, and the walkthroughs of the survey editor,
 * the cycle page and the report builder. These journeys run in a browser
 * with the guides on, as a new person's browser is.
 */
test.use({ guides: true });

const SUPER = 'Morgan Ellery';
const ADMIN = 'Priya Castellan';
const STAFF = 'Jonas Lindqvist';

test('Home lists the set-up, the wizard is walked, left and come back to, and its progress is the organisation’s own', async ({
  page,
}) => {
  await signInAs(page, SUPER);
  const list = page.getByTestId('setup-checklist');
  // People, a survey and a cycle exist already; an officer is still owed, so data
  // protection is a step here: with the structure, four of five, read from the organisation.
  await expect(list).toContainText('4 of 5');
  await page.getByTestId('setup-resume').click();

  const title = (name: string) => page.getByRole('heading', { level: 1, name });
  const carryOn = page.getByTestId('setup-continue');
  // The set-up was begun long ago: it opens at what is left, not at its first screen.
  await expect(title('Data protection')).toBeVisible();
  await expect(page).toHaveURL(/admin\/setup\?step=protection$/);
  // Full screen: no rail, no tab bar, and nothing of the page beneath to scroll to.
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
  await expect(page.getByText('Step 1 of 5')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight),
  ).toBe(0);
  // What is owed under data protection cannot be passed over.
  await expect(page.getByTestId('setup-skip')).toHaveCount(0);

  await page.getByTestId('setup-leave').click();
  await expect(list).toBeVisible();
  // Each step still open is a way in of its own.
  await list.getByRole('link', { name: /Data protection/ }).click();
  await expect(title('Data protection')).toBeVisible();

  // Nothing is saved without an officer; with one, the step is done.
  await carryOn.click();
  await expect(page.getByRole('main')).toContainText('Enter an e-mail address');
  await page.getByLabel('Data protection officer').fill('Robin Hale');
  await page.getByLabel('Officer e-mail').fill('officer@larkfield.example');
  await carryOn.click();

  // The structure comes before the people: the organisation's own levels, already decided here.
  await expect(title('Your structure')).toBeVisible();
  // A new step is announced by its title, and the keyboard starts from it.
  await expect(title('Your structure')).toBeFocused();
  await expect(page.getByLabel('Name').first()).toHaveValue('Division');
  // Decided once, no shape to start from is offered again.
  await expect(page.getByRole('button', { name: 'Two levels' })).toHaveCount(0);
  await carryOn.click();

  // What the organisation already has is shown as done, with nothing to fill in.
  await expect(title('Your people')).toBeVisible();
  await expect(page.getByTestId('setup-people-count')).toContainText('14 people');
  // Each step is a page of the browser's history: Back is the step before.
  await page.goBack();
  await expect(title('Your structure')).toBeVisible();
  await page.goBack();
  await expect(title('Data protection')).toBeVisible();
  await expect(page.getByLabel('Data protection officer')).toHaveValue('Robin Hale');
  await page.goForward();
  await page.goForward();
  await expect(title('Your people')).toBeVisible();
  await carryOn.click();
  await expect(title('First survey')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(title('Your people')).toBeVisible();
  await carryOn.click();
  await carryOn.click();
  await expect(title('First cycle')).toBeVisible();
  await carryOn.click();

  // Everything is done, so the last screen says so and leads to the cycle.
  await expect(title('All set')).toBeVisible();
  await expect(page.getByTestId('setup-open')).toContainText(/^Open /);
  await page.getByTestId('setup-home').click();
  // Everything that had to be done is done: Home lists nothing.
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(list).toHaveCount(0);
});

test('the set-up opens on a first screen that shows the road, and Start leads to the first step', async ({
  page,
}) => {
  await signInAs(page, SUPER);
  await page.goto(siteUrl('admin/setup?step=welcome'));
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome' })).toBeVisible();
  const road = page.getByTestId('setup-road');
  await expect(road.getByRole('listitem')).toHaveText([
    /Data protection/,
    /Structure/,
    /People/,
    /Survey/,
    /Cycle/,
  ]);
  // The organisation's mark is where a logo is added: a control, named.
  await expect(page.getByRole('button', { name: 'Add a logo' })).toBeVisible();
  await page.getByTestId('setup-start').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Data protection' })).toBeVisible();
  // An address that names no step of this set-up is given the one it resumes at.
  await page.goto(siteUrl('admin/setup?step=elsewhere'));
  await expect(page).toHaveURL(/admin\/setup\?step=protection$/);
});

test('where less motion is asked for, each place of the set-up stands whole and still, its title in focus', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await signInAs(page, SUPER);
  await page.goto(siteUrl('admin/setup?step=welcome'));
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome' })).toBeVisible();
  const still = () =>
    page.evaluate(() => ({
      moving: document.getAnimations().filter((one) => one.playState === 'running').length,
      hidden: Array.from(document.querySelectorAll<HTMLElement>('app-setup-page [data-in]')).filter(
        // A faint line of a drawing is faint at rest; nothing is unseen, and nothing is off its place.
        (el) => getComputedStyle(el).opacity === '0' || getComputedStyle(el).transform !== 'none',
      ).length,
    }));
  expect(await still()).toEqual({ moving: 0, hidden: 0 });
  await page.getByTestId('setup-start').click();
  for (const name of ['Data protection', 'Structure', 'Your people', 'First survey']) {
    const title = page.getByRole('heading', { level: 1, name });
    await expect(title).toBeFocused();
    expect(await still()).toEqual({ moving: 0, hidden: 0 });
    if (name === 'Data protection') {
      await page.getByLabel('Data protection officer').fill('Robin Hale');
      await page.getByLabel('Officer e-mail').fill('officer@larkfield.example');
    }
    await page.getByTestId('setup-continue').click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'First cycle' })).toBeFocused();
  expect(await still()).toEqual({ moving: 0, hidden: 0 });
});

test('the list of the set-up on Home can be put away, and stays away', async ({
  page,
}) => {
  await signInAs(page, SUPER);
  await expect(page.getByTestId('setup-checklist')).toBeVisible();
  await page.getByTestId('setup-dismiss').click();
  await expect(page.getByTestId('setup-checklist')).toHaveCount(0);
  // Put away is not lost: the account's menu keeps a way back while anything is left.
  await expect(page.getByTestId('menu-setup').first()).toHaveAttribute('href', /admin\/setup$/);
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(page.getByTestId('setup-checklist')).toHaveCount(0);
  // An administrator whose steps are all done is shown none.
  await signInAs(page, ADMIN);
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(page.getByTestId('setup-checklist')).toHaveCount(0);
});

test('a member is welcomed once, with what is asked of them and the reviews that wait', async ({
  page,
}) => {
  await page.goto(siteUrl());
  await page.getByRole('button', { name: new RegExp(`^${STAFF}`) }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Welcome' })).toBeVisible();
  await expect(page).toHaveURL(/\/survey\/welcome$/);
  const main = page.getByRole('main');
  for (const words of [STAFF, 'Rate your colleagues', 'Add a comment', 'Read your report']) {
    await expect(main).toContainText(words);
  }
  await expect(page.getByTestId('welcome-waiting')).toContainText(/\d+ reviews? waiting/);
  // The whole window: nothing of the page beneath to scroll to.
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight),
  ).toBe(0);
  await page.getByTestId('welcome-start').click();
  await expect(page).toHaveURL(/\/survey$/);
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  // Once: the address of My feedback is My feedback from now on.
  await page.goto(siteUrl('survey'));
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(page).toHaveURL(/\/survey$/);
});

/** Walks a walkthrough from its first mark to its last and says how many there were. */
async function walk(page: import('@playwright/test').Page): Promise<number> {
  const mark = page.getByTestId('tour-mark');
  await expect(mark).toBeVisible();
  const next = mark.getByRole('button', { name: 'Next' });
  const done = mark.getByRole('button', { name: 'Done' });
  let seen = 1;
  for (;;) {
    // The mark is settled once one of its two ways on can be seen.
    await expect(next.or(done)).toBeVisible();
    if (!(await next.isVisible())) break;
    // A label of two to five words, and the count of where it stands.
    const before = (await mark.innerText()).trim();
    const words = (await mark.locator('.label').innerText()).trim().split(/\s+/);
    expect(words.length).toBeGreaterThanOrEqual(2);
    expect(words.length).toBeLessThanOrEqual(5);
    await next.click();
    // The next mark has arrived when the words have changed.
    await expect
      .poll(async () => (await mark.innerText()).trim())
      .not.toBe(before);
    seen++;
  }
  await mark.getByRole('button', { name: 'Done' }).click();
  await expect(mark).toHaveCount(0);
  return seen;
}

test('the survey editor is walked through once, never in the way, and again when asked', async ({
  page,
}) => {
  await signInAs(page, ADMIN);
  await page.goto(siteUrl('admin/surveys/new/details'));
  const mark = page.getByTestId('tour-mark');
  await expect(mark).toBeVisible();
  await expect(mark).toContainText('1 of 3');
  // It is a label beside the page, not a curtain over it: the page still takes typing.
  await page.getByLabel('Title').fill('Typed while the walkthrough is open');
  await expect(page.getByLabel('Title')).toHaveValue('Typed while the walkthrough is open');
  // Keys: the arrows move, Escape closes.
  await mark.getByRole('button', { name: 'Next' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(mark).toContainText('2 of 3');
  await page.keyboard.press('ArrowLeft');
  await expect(mark).toContainText('1 of 3');
  await page.keyboard.press('Escape');
  await expect(mark).toHaveCount(0);
  const help = page.getByRole('button', { name: 'Walkthrough' });
  await expect(help).toBeFocused();

  // Shown once: the page opened again shows nothing unasked.
  await page.reload();
  await expect(help).toBeVisible();
  await expect(mark).toHaveCount(0);
  const kept = await page.evaluate((key) => localStorage.getItem(key) ?? '', ONBOARDING_KEY);
  expect(kept).toContain('survey-editor');

  // Asked for, it is walked from the first mark to the last.
  await help.click();
  expect(await walk(page)).toBe(3);
  // Skip closes it at any mark.
  await help.click();
  await mark.getByRole('button', { name: 'Skip' }).click();
  await expect(mark).toHaveCount(0);
});

test('the cycle page and the report builder each have a walkthrough of three to five marks', async ({
  page,
}) => {
  await signInAs(page, ADMIN);
  await page.goto(siteUrl('admin/cycles'));
  await page.locator('main a[href*="/admin/cycles/"]:not([href$="/new"])').first().click();
  const onCycle = await walk(page);
  expect(onCycle).toBeGreaterThanOrEqual(3);
  expect(onCycle).toBeLessThanOrEqual(5);

  await page.goto(siteUrl('admin/report-templates'));
  await page.locator('main a[href*="/admin/report-templates/"]').first().click();
  const onBuilder = await walk(page);
  expect(onBuilder).toBeGreaterThanOrEqual(3);
  expect(onBuilder).toBeLessThanOrEqual(5);
  await expect(page.getByRole('button', { name: 'Walkthrough' })).toBeVisible();
});
