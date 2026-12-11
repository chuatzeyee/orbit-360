import {
  answerAndSubmit,
  continuePastNotice,
  formOf,
} from '../support/answering';
import {
  activate,
  addReviewee,
  createDraftCycle,
  generateAssignments,
} from '../support/cycle';
import { dialog, expect, openFromMenu, signInAs, test } from '../support/site';

const SURVEY = 'Team pulse';
const QUESTION = 'Lifts the mood of the team.';
const CYCLE = 'Pulse check';

test('a questionnaire is written, published and used in a cycle', async ({
  page,
}) => {
  await signInAs(page, 'Priya Castellan');

  await test.step('the questionnaire is written in its four steps', async () => {
    await openFromMenu(page, 'Surveys');
    await page.getByRole('link', { name: 'New survey' }).click();
    await page.getByLabel('Title', { exact: true }).fill(SURVEY);
    await page.getByRole('button', { name: 'Continue to sections' }).click();
    await page.getByRole('button', { name: 'Add section' }).click();
    await page.getByLabel('Section name').fill('Pulse');
    await page.getByRole('button', { name: 'Continue to questions' }).click();
    await page.getByRole('button', { name: 'Add question' }).click();
    const question = page.getByRole('region', {
      name: 'Settings for question 1',
    });
    await question.getByLabel('Title', { exact: true }).fill('Team spirit');
    await question.getByLabel('Question text').fill(QUESTION);
    await question.getByLabel('Category').fill('Pulse');
    await page.getByRole('button', { name: 'Continue to review' }).click();
    await expect(
      page.getByRole('region', { name: 'Publishing checks' }),
    ).toContainText('Every item is valid');
  });

  await test.step('it is published as version 1', async () => {
    await page.getByRole('button', { name: 'Publish survey' }).click();
    await dialog(page).getByRole('button', { name: 'Publish survey' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: SURVEY }),
    ).toBeVisible();
    await expect(page.getByRole('main')).toContainText('Published');
    await openFromMenu(page, 'Surveys');
    await expect(page.getByRole('main')).toContainText('2 surveys');
  });

  await test.step('a cycle is created from it and activated', async () => {
    await createDraftCycle(page, { name: CYCLE, survey: new RegExp(SURVEY) });
    await expect(page.getByRole('main')).toContainText(`${SURVEY}, version 1`);
    await addReviewee(page, 'Bao Nguyen-Hart');
    await generateAssignments(page);
    await activate(page);
  });

  await test.step('a reviewer is asked its question and submits', async () => {
    await signInAs(page, 'Bao Nguyen-Hart');
    // The reviewee is told of the cycle on arrival, once: the form then opens freely.
    expect(await continuePastNotice(page)).toBe(true);
    await openFromMenu(page, 'My feedback');
    await formOf(page, CYCLE).getByRole('link').click();
    expect(await continuePastNotice(page)).toBe(false);
    await expect(
      page.getByRole('radiogroup', { name: QUESTION }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'Back to My feedback' }).click();
    await answerAndSubmit(page, { cycle: CYCLE, rating: 5, comment: '' });
  });
});
