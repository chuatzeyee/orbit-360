import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { continuePastNotice, formOf } from '../support/answering';
import {
  activate,
  addReviewee,
  generateAssignments,
} from '../support/cycle';
import {
  expect,
  openFromMenu,
  signInAs,
  test,
  type Watch,
} from '../support/site';

/**
 * The AI coach, walked on its scripted stand-in: the test-only build calls no
 * model and no network. A super administrator switches it on with a support
 * contact; a reader then talks their own report through beside the guide, on
 * a phone as a sheet and on a desk as a column; a question about who wrote a
 * comment gets the fixed reply; a message that says distress is stopped on
 * the device; a limit and a failure each say one line and lead on to the
 * guide. A cycle's own switch is set while it is a draft, and its reviewers
 * are told in the notice. With `ORBIT_SHOTS` naming a folder, each state is
 * pictured there in both themes.
 */
const SUPER = 'Morgan Ellery';
const READER = 'Tomasz Vale';
const CYCLE = 'Spring feedback round';
const CONTACT = 'People team, people@larkfield.example';
const SHOTS = process.env['ORBIT_SHOTS'];
const SIZES = [
  { name: 'a phone', width: 393, height: 852 },
  { name: 'a desk', width: 1440, height: 900 },
] as const;

async function picture(page: Page, name: string): Promise<void> {
  const { width } = page.viewportSize() ?? { width: 0 };
  for (const theme of ['light', 'dark'] as const) {
    await page.evaluate((chosen) => {
      document.documentElement.setAttribute('data-theme', chosen);
    }, theme);
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({
        path: join(SHOTS, `${name}-${width}-${theme}.png`),
        animations: 'disabled',
      });
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `${name} at ${width} in ${theme}`).toBeLessThanOrEqual(0);
  }
  await page.evaluate(() =>
    document.documentElement.setAttribute('data-theme', 'light'),
  );
}

const card = (page: Page) => page.getByTestId('coach-settings');
const coach = (page: Page) => page.getByTestId('coach');
const turns = (watch: Watch) =>
  watch.answers.filter(({ path }) => /^\/coach\/cycles\/[^/]+\/turn$/.test(path));

/** As the super administrator: Organisation settings, the switch on, a support contact, Save. */
async function switchOn(page: Page): Promise<void> {
  await signInAs(page, SUPER);
  await openFromMenu(page, 'Organisation settings');
  await expect(card(page)).toBeVisible();
  const box = card(page).getByRole('switch', { name: 'On for this organisation' });
  await expect(box).not.toBeChecked();
  await box.check({ force: true });
  // A reader in distress is shown the contact: without one the coach stays off.
  await card(page).getByRole('button', { name: 'Save AI coach' }).click();
  await expect(card(page)).toContainText('Enter a support contact');
  await card(page).getByLabel('Support contact').fill(CONTACT);
  await card(page).getByRole('button', { name: 'Save AI coach' }).click();
  await expect(card(page).getByRole('status')).toHaveText('Saved');
}

/** As the reader: Reports, the released report of the sample cycle, past its notice. */
async function openOwnReport(page: Page): Promise<void> {
  await signInAs(page, READER);
  await openFromMenu(page, 'Reports');
  await page
    .locator('article')
    .filter({ hasText: CYCLE })
    .getByRole('link', { name: 'Open report' })
    .click();
  await expect(
    page.getByRole('main').getByRole('heading', { level: 1, name: READER }),
  ).toBeVisible();
  await continuePastNotice(page);
}

const say = async (page: Page, text: string): Promise<void> => {
  await coach(page).getByRole('textbox', { name: 'Message' }).fill(text);
  await coach(page).getByRole('button', { name: 'Send' }).click();
};

test('the coach is on no page until a super administrator switches it on', async ({
  page,
  watch,
}) => {
  await openOwnReport(page);
  await page.getByRole('button', { name: 'Guide' }).click();
  await expect(page.locator('app-report-guide')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Talk it through' })).toHaveCount(0);
  await expect(page.locator('app-coach')).toHaveCount(0);
  expect(turns(watch)).toEqual([]);
});

for (const size of SIZES) {
  test(`a reader talks their own report through on ${size.name}`, async ({
    page,
    watch,
  }) => {
    test.slow();
    await test.step('the super administrator switches the coach on', async () => {
      await switchOn(page);
      await card(page).scrollIntoViewIfNeeded();
      const before = page.viewportSize() ?? size;
      await page.setViewportSize(size);
      await card(page).scrollIntoViewIfNeeded();
      await picture(page, 'settings');
      await page.setViewportSize(before);
    });

    await test.step('the reader opens the coach from the guide and meets the notice first', async () => {
      await openOwnReport(page);
      await page.setViewportSize(size);
      await page.getByRole('button', { name: 'Guide' }).click();
      await picture(page, 'guide');
      await page.getByRole('button', { name: 'Talk it through' }).click();
      const notice = coach(page).getByTestId('coach-notice');
      await expect(notice).toContainText('This is an AI, not a person.');
      await expect(notice).toContainText('Groq');
      await expect(notice).toContainText('A name somebody typed inside a comment is sent as typed.');
      await expect(coach(page).getByRole('textbox')).toHaveCount(0);
      await picture(page, 'notice');
      await notice.getByRole('button', { name: 'Start' }).click();
    });

    await test.step('it opens on the reader’s own report and four places to start', async () => {
      await expect(coach(page).getByTestId('coach-opening')).toContainText('Highest');
      for (const chip of ['Strengths', 'Gaps', 'A comment or figure', 'Goals']) {
        await expect(coach(page).getByRole('button', { name: chip, exact: true })).toBeVisible();
      }
      const box = coach(page).getByRole('textbox', { name: 'Message' });
      expect(
        await box.evaluate((element) => parseFloat(getComputedStyle(element).fontSize)),
      ).toBeGreaterThanOrEqual(16);
      for (const name of ['Send', 'Close', 'Someone to talk to', 'Strengths']) {
        const target = await coach(page).getByRole('button', { name, exact: true }).boundingBox();
        expect(target?.height ?? 0, `${name} is tall enough to press`).toBeGreaterThanOrEqual(44);
      }
      await picture(page, 'opening');
      expect(turns(watch)).toEqual([]);
    });

    await test.step('a chip is answered with figures drawn from the report', async () => {
      await coach(page).getByRole('button', { name: 'Strengths', exact: true }).click();
      const reply = coach(page).locator('app-coach-reply').first();
      await expect(reply.locator('.figures li').first()).toBeVisible();
      await expect(reply.locator('.ask')).toBeVisible();
      await picture(page, 'reply-figures');
    });

    await test.step('the four ways in stay, with the plan beside them, and step aside while the reader types', async () => {
      const chips = coach(page).getByTestId('coach-chips');
      for (const chip of ['Strengths', 'Gaps', 'A comment or figure', 'Goals', 'Write my plan']) {
        await expect(chips.getByRole('button', { name: chip, exact: true })).toBeAttached();
      }
      await expect(chips.getByRole('button', { name: 'Strengths', exact: true })).toBeVisible();
      const box = coach(page).getByRole('textbox', { name: 'Message' });
      await box.fill('What about the way I run meetings');
      await expect(chips).toHaveCount(0);
      await picture(page, 'typing');
      await box.fill('');
      await expect(chips).toBeVisible();
    });

    await test.step('an ordinary message with a word of the distress check in it is sent like any other', async () => {
      const before = turns(watch).length;
      await say(page, 'I am breaking down my goal into steps');
      await expect(coach(page).getByTestId('distress')).toHaveCount(0);
      await expect.poll(() => turns(watch).length).toBe(before + 1);
    });

    await test.step('a message is answered with a comment of the report, word for word', async () => {
      await say(page, 'What should I make of the comments?');
      const reply = coach(page).locator('app-coach-reply').nth(2);
      const quote = (await reply.locator('blockquote').first().innerText()).trim();
      expect(quote.length).toBeGreaterThan(0);
      // The same words are in the report the reader was given.
      const given = watch.answers.find(({ path }) => /^\/reports\/cycles\/[^/]+\/ratees\/[^/]+$/.test(path));
      expect(given?.text).toContain(JSON.stringify(quote).slice(1, -1));
      await picture(page, 'reply-comment');
    });

    await test.step('who wrote a comment is answered by the fixed text', async () => {
      await say(page, 'Who wrote that comment?');
      await expect(coach(page).locator('app-coach-reply').nth(3)).toContainText(
        'I cannot know who wrote any comment, and I will not guess or narrow it down.',
      );
      await picture(page, 'reply-fixed');
    });

    await test.step('a message that says distress is stopped on the device', async () => {
      const before = turns(watch).length;
      await say(page, 'Honestly I cannot cope with this any more');
      const panel = coach(page).getByTestId('distress');
      await expect(panel).toContainText(CONTACT);
      for (const number of ['1767', '1771', '995']) {
        await expect(panel.getByRole('link', { name: number })).toHaveAttribute('href', `tel:${number}`);
      }
      expect(turns(watch)).toHaveLength(before);
      expect(JSON.stringify(watch.answers)).not.toContain('cannot cope');
      await picture(page, 'distress');
      // The reader can go back: the message is still in the box, on the device, and was sent nowhere.
      await panel.getByRole('button', { name: 'Back to the coach' }).click();
      await expect(panel).toHaveCount(0);
      await expect(coach(page).getByRole('textbox', { name: 'Message' })).toHaveValue('Honestly I cannot cope with this any more');
      expect(turns(watch)).toHaveLength(before);
      await coach(page).getByRole('button', { name: 'Someone to talk to' }).click();
      await coach(page).getByTestId('distress').getByRole('button', { name: 'Back to my report' }).click();
      await expect(coach(page)).toBeHidden();
    });

    await test.step('the conversation is still there when the coach is opened again, and nowhere in storage', async () => {
      await page.getByRole('button', { name: 'Talk it through' }).click();
      await expect(coach(page).locator('app-coach-reply')).toHaveCount(4);
      // Leaving put the panel away and emptied the box.
      await expect(coach(page).getByTestId('distress')).toHaveCount(0);
      await expect(coach(page).getByRole('textbox', { name: 'Message' })).toHaveValue('');
      const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
      expect(kept).not.toContain('What should I make of the comments');
      expect(kept).not.toContain('I cannot know who wrote');
    });

    await test.step('a failure offers Try again, and a limit leads on to the guide', async () => {
      await say(page, 'coach down');
      const refused = coach(page).getByTestId('coach-refused');
      await expect(refused).toContainText('The coach cannot answer right now');
      await expect(refused.getByRole('button', { name: 'Try again' })).toBeVisible();
      await say(page, 'coach limit');
      await expect(refused).toContainText('The coach has reached today’s limit. It opens again at 8 in the morning, Singapore time');
      await expect(coach(page).getByRole('textbox')).toHaveCount(0);
      await picture(page, 'limit');
      await refused.getByRole('button', { name: 'Carry on with the guide' }).click();
      await expect(coach(page)).toBeHidden();
      await expect(page.locator('app-report-guide')).toBeVisible();
    });

    await test.step('the plan is the guide’s own, and says it was written beside the coach', async () => {
      await page.locator('app-report-guide').getByRole('tab', { name: 'Plan' }).click();
      await expect(page.getByRole('button', { name: 'Copy my plan' })).toBeVisible();
      await picture(page, 'plan');
    });
  });
}

test('a cycle’s switch is set in draft, and its reviewers are told in the notice', async ({
  page,
}) => {
  test.slow();
  const NAME = 'Winter round with the coach';
  await switchOn(page);

  await test.step('the box is on the form, and the draft carries it', async () => {
    await openFromMenu(page, 'Cycles');
    await page.getByRole('link', { name: 'Create cycle' }).first().click();
    await page.getByLabel('Name', { exact: true }).fill(NAME);
    await page.getByLabel('Survey version').selectOption({ index: 1 });
    await page.getByLabel('Start date').fill('2026-12-01');
    await page.getByLabel('End date').fill('2027-01-31');
    await page.getByLabel('Purpose').selectOption({ label: 'Development' });
    const box = page.getByRole('checkbox', { name: /AI coach for readers/ });
    await expect(box).not.toBeChecked();
    await box.check();
    await picture(page, 'cycle-form');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /AI coach for readers/ })).toBeChecked();
  });

  await test.step('once the cycle starts the switch is a chip and no longer a box', async () => {
    await addReviewee(page, 'Ines Okafor');
    await generateAssignments(page);
    await activate(page);
    await expect(page.getByRole('checkbox', { name: /AI coach for readers/ })).toHaveCount(0);
    await expect(page.getByTestId('coach')).toHaveText('AI coach');
  });

  await test.step('a reviewer is told before the first answer is kept', async () => {
    await signInAs(page, 'Helena Brook');
    await openFromMenu(page, 'My feedback');
    await formOf(page, NAME).getByRole('link').click();
    const notice = page.getByRole('dialog', { name: 'Notice' });
    await expect(notice).toContainText('may talk their report through with an AI coach');
    await expect(notice).toContainText('would then be sent to Groq');
    await picture(page, 'reviewer-notice');
    const size = page.viewportSize() ?? { width: 1440, height: 900 };
    await page.setViewportSize({ width: 393, height: 852 });
    await picture(page, 'reviewer-notice');
    await page.setViewportSize(size);
    await notice.getByRole('button', { name: 'Continue' }).click();
    await expect(notice).toBeHidden();
  });
});
