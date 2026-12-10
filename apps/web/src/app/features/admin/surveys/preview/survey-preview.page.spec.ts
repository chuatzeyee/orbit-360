import type {
  QuestionId,
  SectionId,
  SurveyDetail,
  SurveyId,
  SurveyImage,
  SurveyImageId,
} from '@orbit360/contract';
import { of, throwError } from 'rxjs';
import { aPicture } from '../../../../shared/ui/survey-images/testing';
import { addQuestion, changeQuestion } from '../draft/draft-edits';
import type { SurveyDraftStore } from '../survey-draft.store';
import {
  allSaid,
  control,
  found,
  render,
  said,
  settle,
} from '../testing/render.testing';
import { aStoreSetUp } from '../testing/store.testing';
import {
  SURVEY,
  aChoice,
  aDefinition,
  aDetail,
  aPublishedDetail,
  aRating,
  aSection,
  aText,
  anId,
} from '../testing/survey.testing';
import { SurveyPreviewPage } from './survey-preview.page';
import { PICTURES_NOT_READ, SurveyPicturesReader } from './survey-pictures.reader';

/** Two sections: three rating questions and a multiple-choice question, then a text question. */
const survey = (extra: Partial<SurveyDetail['definition']> = {}) =>
  aDefinition({
    sections: [
      aSection(1, {
        name: 'Working with others',
        description: 'How each person works with the people around them.',
        questions: [
          aRating(101, {
            text: 'Communicates clearly',
            selfText: 'I communicate clearly',
          }),
          aRating(102, {
            text: 'Listens',
            ratingDisplay: 'NUMERIC',
            scale: {
              min: 0,
              max: 10,
              step: 1,
              minLabel: 'Never',
              maxLabel: 'Always',
            },
          }),
          aRating(103, {
            text: 'Stays calm',
            isRequired: false,
            ratingDisplay: 'SLIDER',
            scale: { min: 1, max: 7, step: 1, minLabel: null, maxLabel: null },
          }),
          aChoice(104, { text: 'When do they share?', allowsMultiple: true }),
        ],
      }),
      aSection(2, {
        name: 'In your words',
        questions: [aText(201, { text: 'What should they keep doing?' })],
      }),
    ],
    ...extra,
  });

/** The survey's pictures as the server holds them, or a read that fails. */
type PicturesRead = readonly SurveyImage[] | 'FAILS';

function draw(
  detail: SurveyDetail = aDetail({ definition: survey() }),
  from?: string,
  edit?: (store: SurveyDraftStore) => void,
  pictures: PicturesRead = [],
) {
  const setUp = aStoreSetUp();
  const picturesOf = vi.fn((_: SurveyId) =>
    pictures === 'FAILS' ? throwError(() => new Error('no answer')) : of(pictures),
  );
  let store!: SurveyDraftStore;
  const fixture = render(
    SurveyPreviewPage,
    from ? { from } : {},
    [
      ...setUp.providers,
      { provide: SurveyPicturesReader, useValue: { read: picturesOf } },
    ],
    () => {
      store = setUp.opened(detail);
      edit?.(store);
    },
  );
  const root = fixture.nativeElement as HTMLElement;
  return {
    ...setUp,
    fixture,
    root,
    store,
    picturesOf,
    wordings: () =>
      allSaid(
        root,
        '[role="tabpanel"]:not([hidden]) [role="heading"][aria-level="3"]',
      ),
    sectionTitles: () => allSaid(root, '[role="tabpanel"]:not([hidden]) h2'),
    tab: (words: string) =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]')).find(
        (tab) => said(tab) === words,
      ) as HTMLButtonElement,
    async press(element: HTMLElement) {
      element.click();
      await settle(fixture);
    },
  };
}

describe('SurveyPreviewPage', () => {
  afterEach(() => document.body.replaceChildren());

  describe('a page, not a dialog', () => {
    it('is headed "Preview", with a line above the form saying that it is a preview', () => {
      const { root } = draw();

      expect(said(root.querySelector('h1'))).toBe('Preview');
      expect(said(root.querySelector('.notice'))).toBe(
        'Answers are not saved.',
      );
      expect(root.querySelector('dialog, [role="dialog"]')).toBeNull();
    });

    it('puts focus on its heading when it opens', async () => {
      const { fixture, root } = draw();
      await settle(fixture);

      expect(document.activeElement).toBe(root.querySelector('h1'));
    });

    it('its link back names where the person came from, and leads there', () => {
      const from = (place?: string) => {
        const link = found<HTMLAnchorElement>(
          draw(undefined, place).root,
          'a.back',
        );
        return [said(link), link.getAttribute('href')];
      };

      expect(from('review')).toEqual([
        'Back to review',
        `/admin/surveys/${SURVEY}/review`,
      ]);
      expect(from('questions')).toEqual([
        'Back to questions',
        `/admin/surveys/${SURVEY}/questions`,
      ]);
      expect(from('overview')).toEqual([
        'Back to the survey',
        `/admin/surveys/${SURVEY}/overview`,
      ]);
      expect(from('list')).toEqual(['Back to surveys', '/admin/surveys']);
    });

    it('leads back to the list where the address says nothing, or says a place it does not know', () => {
      expect(found(draw().root, 'a.back').getAttribute('href')).toBe(
        '/admin/surveys',
      );
      expect(
        found(
          draw(undefined, 'https://elsewhere.example').root,
          'a.back',
        ).getAttribute('href'),
      ).toBe('/admin/surveys');
    });

    it('shows the survey’s title and description above the form', () => {
      const { root } = draw();

      expect(said(root.querySelector('.survey-title'))).toBe(
        'Year-end 360 survey',
      );
      expect(said(root.querySelector('.survey-about'))).toBe(
        'What we ask at the end of the year.',
      );
    });
  });

  describe('the two views', () => {
    it('offers "Feedback for a reviewee" and "Self-assessment" as tabs, the first selected', () => {
      const { root, tab } = draw();

      expect(allSaid(root, '[role="tab"]')).toEqual([
        'Feedback for a reviewee',
        'Self-assessment',
      ]);
      expect(tab('Feedback for a reviewee').getAttribute('aria-selected')).toBe(
        'true',
      );
    });

    it('as someone rating a colleague every question shows its question text', () => {
      expect(draw().wordings()).toEqual([
        'Communicates clearly',
        'Listens',
        'Stays calm',
        'When do they share?',
      ]);
    });

    it('as someone rating themselves a question shows its self-assessment wording where it has one, and its question text where it has none', async () => {
      const { tab, wordings, press } = draw();

      await press(tab('Self-assessment'));

      expect(wordings()).toEqual([
        'I communicate clearly',
        'Listens',
        'Stays calm',
        'When do they share?',
      ]);
    });
  });

  describe('the display mode', () => {
    it('one section at a time: the first section, with a list of the sections and a button that names the next', () => {
      const { root, sectionTitles } = draw();

      expect(sectionTitles()).toEqual(['Working with others']);
      expect(said(root.querySelector('.section-count'))).toBe('Section 1 of 2');
      expect(allSaid(root, '.sec-list .step-name')).toEqual([
        'Working with others',
        'In your words',
      ]);
      expect(allSaid(root, '.sec-list .s')).toEqual([
        '4 questions',
        '1 question',
      ]);
      expect(allSaid(root, '.moves button')).toEqual([
        'Continue to In your words',
      ]);
    });

    it('its buttons only move: the next section is shown, with a button back, and the numbers carry on', async () => {
      const { root, sectionTitles, wordings, press, saves } = draw();

      await press(control(root, 'Continue to In your words'));

      expect(sectionTitles()).toEqual(['In your words']);
      expect(wordings()).toEqual(['What should they keep doing?']);
      expect(allSaid(root, '[role="tabpanel"]:not([hidden]) .q-num')).toEqual([
        '5',
      ]);
      expect(allSaid(root, '.moves button')).toEqual([
        'Back to Working with others',
      ]);
      expect(saves).toEqual([]);
    });

    it('all on one page: every section and every question, and no list of sections', () => {
      const { root, sectionTitles, wordings } = draw(
        aDetail({ definition: survey({ displayMode: 'ALL_AT_ONCE' }) }),
      );

      expect(sectionTitles()).toEqual(['Working with others', 'In your words']);
      expect(wordings()).toHaveLength(5);
      expect(allSaid(root, '[role="tabpanel"]:not([hidden]) .q-num')).toEqual([
        '1',
        '2',
        '3',
        '4',
        '5',
      ]);
      expect(root.querySelector('app-stepper, .moves')).toBeNull();
    });
  });

  describe('what a reviewer will see', () => {
    it('the three rating questions as stars, numbered buttons with a label at each end, and a slider; options with "several"; required marks', () => {
      const { root } = draw();
      const panel = found(root, '[role="tabpanel"]:not([hidden])');

      expect(panel.querySelectorAll('app-stars')).toHaveLength(1);
      expect(panel.querySelectorAll('app-scale input')).toHaveLength(11);
      expect(said(panel.querySelector('.q-ends'))).toBe(
        '0 means Never. 10 means Always.',
      );
      expect(
        panel
          .querySelector('app-slider input[type="range"]')
          ?.getAttribute('max'),
      ).toBe('7');
      expect(allSaid(panel, '.q-meta')).toEqual([
        'Required.',
        'Required.',
        'Optional.',
        'Required. Choose any that apply.',
      ]);
      expect(said(panel.querySelector('.lede'))).toBe(
        'How each person works with the people around them.',
      );
    });

    it('is read-only: no control accepts an answer, and nothing in it saves or publishes', () => {
      const { root } = draw();
      const controls = Array.from(
        root.querySelectorAll<HTMLInputElement>(
          '[role="tabpanel"] input, [role="tabpanel"] textarea',
        ),
      );

      expect(controls.length).toBeGreaterThan(10);
      expect(controls.every((input) => input.disabled)).toBe(true);
      expect(said(root)).not.toMatch(/Save|Publish|Submit/);
    });

    it('has no "Viewing as" selector and no fixed progress line', () => {
      const { root } = draw();

      expect(
        Array.from(root.querySelectorAll('select')).filter(
          (select) => !select.closest('app-stepper'),
        ),
      ).toEqual([]);
      expect(said(root)).not.toMatch(/Viewing as|% complete/i);
    });
  });

  describe('where what it draws comes from', () => {
    it('opened from a step with unsaved changes it shows them, and no request is made', () => {
      const { reads, saves, wordings, store } = draw(
        aDetail({ definition: survey() }),
        'questions',
        (open) => {
          open.edit(
            changeQuestion(anId<QuestionId>(101), {
              text: 'Communicates very clearly',
            }),
          );
          open.edit(addQuestion(anId<SectionId>(1), 'new-q'));
          open.edit(changeQuestion('new-q', { text: 'Not saved yet' }));
        },
      );

      expect(wordings()).toEqual([
        'Communicates very clearly',
        'Listens',
        'Stays calm',
        'When do they share?',
        'Not saved yet',
      ]);
      expect(reads).toHaveLength(1);
      expect(saves).toEqual([]);
      expect(store.isDirty()).toBe(true);
    });

    it('a survey with no draft is drawn from its latest version, complete', () => {
      const { sectionTitles, wordings } = draw(
        aPublishedDetail({
          definition: survey({ displayMode: 'ALL_AT_ONCE' }),
        }),
      );

      expect(sectionTitles()).toEqual(['Working with others', 'In your words']);
      expect(wordings()).toHaveLength(5);
    });

    it('shows the survey’s pictures where the form does: a section’s under its description, a question’s under its wording', () => {
      const map = aPicture({
        id: anId<SurveyImageId>(701),
        kind: 'SECTION',
        itemId: anId<SectionId>(1),
        altText: 'The Collaboration map',
      });
      const quadrants = aPicture({
        id: anId<SurveyImageId>(702),
        kind: 'QUESTION',
        itemId: anId<QuestionId>(102),
        altText: 'The four quadrants',
        caption: 'Where each answer sits.',
      });
      const { root, picturesOf } = draw(
        aDetail({ definition: survey({ displayMode: 'ALL_AT_ONCE' }) }),
        undefined,
        undefined,
        [map, quadrants],
      );

      expect(picturesOf).toHaveBeenCalledWith(SURVEY);
      const panel = found(root, '[role="tabpanel"]:not([hidden])');
      const section = found(panel, '.part > .pictures');
      expect(found(section, 'img').getAttribute('alt')).toBe('The Collaboration map');
      expect(found(section, 'a').getAttribute('href')).toBe(map.contentUrl);
      const questions = panel.querySelectorAll('app-question-view');
      expect(questions[0].querySelector('img')).toBeNull();
      expect(questions[1].querySelector('.q-pictures img')?.getAttribute('alt')).toBe(
        'The four quadrants',
      );
      expect(said(questions[1].querySelector('figcaption'))).toBe('Where each answer sits.');
    });

    it('still shows the survey when its pictures cannot be read, and says so', () => {
      const { root, wordings } = draw(undefined, undefined, undefined, 'FAILS');

      expect(said(root.querySelector('.pictures-note'))).toBe(PICTURES_NOT_READ);
      expect(root.querySelector('img')).toBeNull();
      expect(wordings()).toHaveLength(4);
    });

    it('a survey with no section yet says that there is nothing to preview', () => {
      const { root } = draw(
        aDetail({ definition: aDefinition({ sections: [] }) }),
      );

      expect(said(root.querySelector('.none'))).toBe(
        'No sections to preview yet',
      );
    });
  });

  it('shows text that looks like markup exactly as typed', () => {
    const { root, wordings } = draw(
      aDetail({
        definition: aDefinition({
          title: '<b>T</b>',
          sections: [
            aSection(1, {
              name: '<i>S</i>',
              questions: [aRating(1, { text: '<u>Q</u>' })],
            }),
          ],
        }),
      }),
    );

    expect(said(root.querySelector('.survey-title'))).toBe('<b>T</b>');
    expect(wordings()).toEqual(['<u>Q</u>']);
    expect(root.querySelector('b, i, u')).toBeNull();
  });
});
