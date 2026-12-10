import type { SurveyDetail, SurveyId } from '@orbit360/contract';
import { ApiFailure } from '../../../../core/api/api-failure';
import type { SurveyDraftStore } from '../survey-draft.store';
import {
  allSaid,
  found,
  render,
  said,
  settle,
  type,
} from '../testing/render.testing';
import { aStoreSetUp, answer } from '../testing/store.testing';
import { aDefinition, aDetail, anId } from '../testing/survey.testing';
import { DetailsStepComponent } from './details-step.component';

function draw(detail: SurveyDetail | 'new' = aDetail()) {
  const setUp = aStoreSetUp();
  let store!: SurveyDraftStore;
  const fixture = render(DetailsStepComponent, {}, setUp.providers, () => {
    store = detail === 'new' ? setUp.openedNew() : setUp.opened(detail);
  });
  const root = fixture.nativeElement as HTMLElement;
  return {
    ...setUp,
    fixture,
    root,
    store,
    title: () =>
      found<HTMLInputElement>(root, '[data-at="survey:title"] input'),
    description: () =>
      found<HTMLTextAreaElement>(
        root,
        '[data-at="survey:description"] textarea',
      ),
    mode: (value: string) =>
      found<HTMLInputElement>(root, `input[type="radio"][value="${value}"]`),
  };
}

describe('DetailsStepComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('opens with its plain name as the page’s heading, and says which step it is', () => {
    const { root } = draw();

    expect(said(root.querySelector('h1'))).toBe('Details');
    expect(said(root.querySelector('.step-count'))).toBe('Step 1 of 4');
  });

  it('shows the title and the description in labelled fields, with their limits as hints', () => {
    const { root, title, description } = draw();

    expect(title().value).toBe('Year-end 360 survey');
    expect(description().value).toBe('What we ask at the end of the year.');
    expect(said(root.querySelector(`label[for="${title().id}"]`))).toBe(
      'Title',
    );
    expect(said(root.querySelector(`label[for="${description().id}"]`))).toBe(
      'Description',
    );
    expect(allSaid(root, '.field-hint')).toEqual([
      'Required. Up to 500 characters.',
      'Optional. Up to 2,000 characters.',
    ]);
  });

  it('offers the display mode as a radio group of two lines, in the words of the accepted design', () => {
    const { root, mode } = draw();

    expect(said(root.querySelector('fieldset legend'))).toBe(
      'Layout',
    );
    expect(allSaid(root, 'fieldset label .mode-name')).toEqual([
      'One section at a time',
      'All on one page',
    ]);
    expect(mode('SEQUENTIAL').checked).toBe(true);
    expect(mode('SEQUENTIAL').name).toBe(mode('ALL_AT_ONCE').name);
  });

  it('a new survey is one section at a time unless the author chooses otherwise', () => {
    const { store, mode } = draw('new');

    expect(mode('SEQUENTIAL').checked).toBe(true);
    expect(store.draft().displayMode).toBe('SEQUENTIAL');
  });

  it('what is typed and chosen goes into the working copy, and nowhere else', () => {
    const { store, title, description, mode, saves, creates } = draw();

    type(title(), 'Team 360');
    type(description(), '');
    mode('ALL_AT_ONCE').click();

    expect(store.draft()).toMatchObject({
      title: 'Team 360',
      description: '',
      displayMode: 'ALL_AT_ONCE',
    });
    expect(saves).toEqual([]);
    expect(creates).toEqual([]);
  });

  it('a title of spaces: nothing is said while it is typed', () => {
    const { root, title } = draw('new');

    type(title(), '   ');

    expect(root.querySelector('.field-error')).toBeNull();
  });

  it('a title of spaces keeps the person on the step, with the message tied to the field, and nothing is created', async () => {
    const { fixture, root, store, title, creates } = draw('new');
    type(title(), '   ');

    expect(await store.moveTo('details', 'sections')).toBe('details');
    fixture.detectChanges();

    const message = found(root, '.field-error');
    expect(said(message)).toBe('Enter a title for the survey.');
    expect(title().getAttribute('aria-invalid')).toBe('true');
    expect(title().getAttribute('aria-describedby')).toContain(message.id);
    expect(creates).toEqual([]);
  });

  it('pressing "Continue to sections" twice creates one survey', async () => {
    const { store, title, creates } = draw('new');
    type(title(), 'Team 360');

    const first = store.moveTo('details', 'sections');
    const second = store.moveTo('details', 'sections');
    await Promise.resolve();

    expect(creates.map((create) => create.request)).toEqual([
      { title: 'Team 360', description: null, displayMode: 'SEQUENTIAL' },
    ]);
    answer(
      creates[0],
      aDetail({
        id: anId<SurveyId>(77),
        definition: aDefinition({
          title: 'Team 360',
          description: null,
          sections: [],
        }),
      }),
    );
    expect(await Promise.all([first, second])).toEqual([
      'sections',
      'sections',
    ]);
    expect(creates).toHaveLength(1);
  });

  it('a title another survey already has: the refusal is said beside the title, and what was typed is kept', async () => {
    const { fixture, root, store, title, creates } = draw('new');
    type(title(), 'team 360 ');

    const saving = store.save();
    creates[0].answer.error(
      new ApiFailure(409, 'SURVEY_TITLE_TAKEN', 'Taken.', undefined, 'req-2'),
    );
    await saving;
    await settle(fixture);

    expect(said(root.querySelector('.field-error'))).toBe(
      'Another survey already has this title. Choose a different title.',
    );
    expect(title().getAttribute('aria-invalid')).toBe('true');
    expect(title().value).toBe('team 360 ');
  });

  it('shows a title that looks like markup exactly as typed', () => {
    const { root, title } = draw(
      aDetail({ definition: aDefinition({ title: '<b>Clear</b>' }) }),
    );

    expect(title().value).toBe('<b>Clear</b>');
    expect(root.querySelector('b')).toBeNull();
  });
});
