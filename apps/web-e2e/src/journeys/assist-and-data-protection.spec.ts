import { addReviewee, createDraftCycle } from '../support/cycle';
import { dialog, expect, openFromMenu, signInAs, test } from '../support/site';

/**
 * Help that runs in the browser, and a person's own data. Nothing here
 * calls a model: a prompt is copied, a result is pasted, and what is pasted
 * goes through the questionnaire's own rules.
 */

const PASTED = JSON.stringify({
  title: 'Pasted questionnaire',
  sections: [
    {
      name: 'Working with others',
      questions: [
        {
          kind: 'RATING',
          title: 'Listening',
          text: 'Listens before answering',
          category: 'Teamwork',
        },
        {
          kind: 'TEXT',
          title: 'Keep doing',
          text: 'What should this colleague keep doing? Give an example',
          category: 'Comments',
        },
      ],
    },
  ],
});

test('an administrator starts from a starter, pastes a result, checks a cycle and copies a message', async ({
  page,
}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await signInAs(page, 'Priya Castellan');

  await test.step('a new questionnaire starts from a starter, and its wording is checked', async () => {
    await openFromMenu(page, 'Surveys');
    await page.getByRole('link', { name: 'New survey' }).click();
    await page.getByLabel('Start from').selectOption({ label: 'Leading a team' });
    await expect(page.getByLabel('Title', { exact: true })).not.toHaveValue('');
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await expect(page.getByTestId('questionnaire-notes')).toBeVisible();
  });

  await test.step('a prompt is copied with no name in it, and a pasted result replaces the draft', async () => {
    await page.getByRole('button', { name: 'Copy a prompt' }).click();
    await dialog(page).getByLabel('Role reviewed').fill('Reviews for Ms Tan');
    await expect(dialog(page).getByRole('alert')).toHaveText('No names of people');
    await dialog(page).getByLabel('Role reviewed').fill('Team lead');
    await dialog(page).getByLabel('What matters here').fill('Clear handovers');
    await dialog(page).getByRole('button', { name: 'Copy' }).click();
    await expect(dialog(page).getByRole('button', { name: 'Copied' })).toBeVisible();
    const prompt = await copied();
    expect(prompt).toContain('The role reviewed: Team lead');
    expect(prompt).toContain('No names of real people');
    await dialog(page).getByRole('button', { name: 'Close' }).click();

    await page.getByRole('button', { name: 'Paste the result' }).click();
    await dialog(page).getByLabel('Result').fill('{"title":"x","sections":"no"}');
    await dialog(page).getByRole('button', { name: 'Use' }).click();
    await expect(dialog(page).getByRole('alert')).toBeVisible();
    await dialog(page).getByLabel('Result').fill('```json\n' + PASTED + '\n```');
    await dialog(page).getByRole('button', { name: 'Use' }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
      'Pasted questionnaire',
    );
  });

  await test.step('a draft cycle is checked, and a message is copied for the administrator’s own e-mail', async () => {
    await createDraftCycle(page, { name: 'Assist round', survey: /Working together/ });
    const assist = page.getByRole('region', { name: 'Assist' });
    await expect(assist.getByTestId('purpose')).toContainText('Development');
    // Nothing to check until somebody is reviewed.
    await expect(assist.getByRole('button', { name: 'Check' })).toBeDisabled();
    await addReviewee(page, 'Ines Okafor');
    await page
      .getByRole('navigation', { name: 'Cycle sections' })
      .getByRole('link', { name: /^Overview/ })
      .click();
    await assist.getByRole('button', { name: 'Check' }).click();
    await expect(assist.getByTestId('setup-findings')).toBeVisible();
    await assist.getByRole('button', { name: 'Messages' }).click();
    const messages = assist.getByTestId('messages').getByRole('listitem');
    await expect(messages).toHaveCount(5);
    const toReviewers = messages.filter({ hasText: 'To reviewers' });
    await toReviewers.getByRole('button', { name: 'Copy' }).click();
    await expect(toReviewers.getByRole('button', { name: 'Copied' })).toBeVisible();
    const message = await copied();
    expect(message).toContain('Assist round');
    expect(message).not.toMatch(/[–—·]/);
  });
});

test('a member downloads their data and asks for access, and an administrator answers', async ({
  page,
}) => {
  await signInAs(page, 'Ines Okafor');

  await test.step('the member reads who the officer is, downloads their data and asks', async () => {
    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Data protection' })
      .click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Data protection' }),
    ).toBeVisible();
    await expect(page.getByTestId('facts')).toContainText('Kept for');
    await expect(page.getByTestId('facts')).toContainText('Singapore');

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download my data' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/\.json$/);

    await page.getByRole('button', { name: 'Ask for access' }).click();
    await page.getByLabel('Access').fill('A copy of what is held about me');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByTestId('my-requests')).toContainText(/Open, due /);
  });

  await test.step('an administrator sees the request on the dashboard and answers it', async () => {
    await signInAs(page, 'Priya Castellan');
    await page.getByTestId('open-requests').click();
    const request = page
      .getByTestId('all-requests')
      .getByRole('listitem')
      .filter({ hasText: 'A copy of what is held about me' });
    await expect(request).toContainText('Ines Okafor, Access');
    await request.getByLabel('Note').fill('Sent by e-mail today');
    await request.getByRole('button', { name: 'Answered' }).click();
    await expect(request).toContainText('Answered');
  });

  await test.step('the member sees the answer', async () => {
    await signInAs(page, 'Ines Okafor');
    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Data protection' })
      .click();
    await expect(page.getByTestId('my-requests')).toContainText('Answered');
    await expect(page.getByTestId('my-requests')).toContainText(
      'Sent by e-mail today',
    );
  });
});
