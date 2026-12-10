import type {
  QuestionId,
  SurveyDetail,
  SurveyQuestion,
} from '@orbit360/contract';
import {
  clearBackendMode,
  setBackendMode,
} from '../../../../core/backend/backend-mode';
import type { DraftQuestion } from '../draft/draft-model';
import type { SurveyDraftStore } from '../survey-draft.store';
import {
  allSaid,
  control,
  found,
  render,
  said,
  settle,
  type,
} from '../testing/render.testing';
import { aStoreSetUp } from '../testing/store.testing';
import {
  aChoice,
  aDefinition,
  aDetail,
  aRating,
  aSection,
  aText,
  anId,
} from '../testing/survey.testing';
import { SurveyImagesStore } from '../images/survey-images.store';
import { QuestionInspectorComponent } from './question-inspector.component';

const KEY = anId<QuestionId>(1);

/** The inspector of the one question of a draft, bound to the store as the Questions step binds it. */
function draw(question: SurveyQuestion = aRating(1)) {
  const setUp = aStoreSetUp();
  const detail: SurveyDetail = aDetail({
    definition: aDefinition({
      sections: [aSection(1, { questions: [question] })],
    }),
  });
  let store!: SurveyDraftStore;
  const current = (): DraftQuestion => store.draft().sections[0].questions[0];
  const fixture = render(
    QuestionInspectorComponent,
    {
      // Read once the store is open, which is after this object is written.
      get question() {
        return current();
      },
      position: 1,
    },
    // The questions step provides the picture store the inspector shares with the cards.
    [...setUp.providers, SurveyImagesStore],
    () => (store = setUp.opened(detail)),
  );
  const bind = () => {
    fixture.componentRef.setInput('question', current());
    fixture.detectChanges();
  };
  const root = fixture.nativeElement as HTMLElement;
  return {
    ...setUp,
    fixture,
    root,
    store,
    current,
    /** Draws again with the question as the working copy now holds it. */
    async redraw() {
      bind();
      await settle(fixture);
    },
    field: <T extends HTMLElement = HTMLInputElement>(at: string) =>
      found<T>(
        root,
        `[data-at="${at}"] input, [data-at="${at}"] textarea, [data-at="${at}"] select`,
      ),
    labelOf: (element: HTMLElement) =>
      said(root.querySelector(`label[for="${element.id}"]`)),
    errorAt: (at: string) =>
      said(root.querySelector(`[data-at="${at}"] .field-error`)),
    /** Tries to save, which shows what the wizard's own rules find. */
    async tried() {
      await store.save();
      bind();
      await settle(fixture);
    },
  };
}

function setNumber(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('QuestionInspectorComponent', () => {
  afterEach(() => document.body.replaceChildren());

  describe('what every question has', () => {
    it('shows the title, the question text, the self-assessment wording and the category in labelled fields', () => {
      const { field, labelOf } = draw(
        aRating(1, {
          title: 'Listens',
          text: 'Listens to others.',
          selfText: 'I listen.',
          category: 'Communication',
        }),
      );

      expect(
        [
          `${KEY}:title`,
          `${KEY}:text`,
          `${KEY}:selfText`,
          `${KEY}:category`,
        ].map((at) => [labelOf(field(at)), field(at).value]),
      ).toEqual([
        ['Title', 'Listens'],
        ['Question text', 'Listens to others.'],
        ['Self-assessment wording', 'I listen.'],
        ['Category', 'Communication'],
      ]);
    });

    it('what is typed goes into the working copy', () => {
      const { field, current } = draw();

      type(field(`${KEY}:title`), 'Communicates');
      type(field<HTMLTextAreaElement>(`${KEY}:text`), 'Communicates clearly');
      type(
        field<HTMLTextAreaElement>(`${KEY}:selfText`),
        'I communicate clearly',
      );
      type(field(`${KEY}:category`), 'Teamwork');

      expect(current()).toMatchObject({
        title: 'Communicates',
        text: 'Communicates clearly',
        selfText: 'I communicate clearly',
        category: 'Teamwork',
      });
    });

    it('"Required" is the design system’s switch, a button a keyboard reaches, with its state in words', async () => {
      const { root, current, redraw } = draw();
      const required = found<HTMLButtonElement>(
        root,
        'app-switch button[role="switch"]',
      );

      expect(said(root.querySelector('app-switch .switch-label'))).toBe(
        'Required',
      );
      expect(required.getAttribute('aria-checked')).toBe('true');

      required.click();
      await redraw();

      expect(current().isRequired).toBe(false);
      expect(required.getAttribute('aria-checked')).toBe('false');
    });
  });

  describe('the type', () => {
    it('is a native select of the three types, and of no other', () => {
      const { field } = draw();
      const select = field<HTMLSelectElement>(`${KEY}:type`);

      expect(select.tagName).toBe('SELECT');
      expect(allSaid(select, 'option')).toEqual([
        'Rating',
        'Text',
        'Multiple choice',
      ]);
      expect(select.value).toBe('RATING');
    });

    it('a text question asks for nothing further', async () => {
      const { root, field, current, redraw } = draw();
      const select = field<HTMLSelectElement>(`${KEY}:type`);

      select.value = 'TEXT';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await redraw();

      expect(current().type).toBe('TEXT');
      expect(root.querySelector('.settings')).toBeNull();
      expect(
        root.querySelectorAll('input[type="number"], input[type="radio"]'),
      ).toHaveLength(0);
    });

    it('changing a multiple-choice question to a rating gives it the starting scale and no options', async () => {
      const { root, field, current, redraw } = draw(aChoice(1));
      const select = field<HTMLSelectElement>(`${KEY}:type`);

      select.value = 'RATING';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await redraw();

      expect(current()).toMatchObject({
        type: 'RATING',
        id: KEY,
        title: 'Question 1',
        ratingDisplay: 'STARS',
      });
      expect(root.querySelector('[data-at$=":options"]')).toBeNull();
      expect(field(`${KEY}:scale.max`).value).toBe('5');
    });
  });

  describe('a rating question', () => {
    it('offers the display as a radio group in the words of the rule, with the one in use chosen', () => {
      const { root } = draw(aRating(1, { ratingDisplay: 'NUMERIC' }));
      const group = found(root, 'fieldset.display');

      expect(said(group.querySelector('legend'))).toBe('Shown as');
      expect(allSaid(group, 'label')).toEqual([
        'Stars',
        'Numbered buttons',
        'Slider',
      ]);
      expect(found<HTMLInputElement>(group, 'input:checked').value).toBe(
        'NUMERIC',
      );
    });

    it('sets the scale from 0 to 10, its two end labels and numbered buttons', async () => {
      const { root, field, current, redraw } = draw();

      found<HTMLInputElement>(
        root,
        'fieldset.display input[value="NUMERIC"]',
      ).click();
      setNumber(field(`${KEY}:scale.min`), '0');
      setNumber(field(`${KEY}:scale.max`), '10');
      type(field(`${KEY}:scale.minLabel`), 'Strongly disagree');
      type(field(`${KEY}:scale.maxLabel`), 'Strongly agree');
      await redraw();

      expect(current()).toMatchObject({
        ratingDisplay: 'NUMERIC',
        scale: {
          min: 0,
          max: 10,
          step: 1,
          minLabel: 'Strongly disagree',
          maxLabel: 'Strongly agree',
        },
      });
    });

    it('labels the three numbers of the scale, and holds a number left empty as no number', () => {
      const { field, labelOf, current } = draw();

      expect(
        ['scale.min', 'scale.max', 'scale.step'].map((name) =>
          labelOf(field(`${KEY}:${name}`)),
        ),
      ).toEqual(['Lowest value', 'Highest value', 'Step']);
      setNumber(field(`${KEY}:scale.max`), '');
      const now = current();
      expect(now.type === 'RATING' && Number.isNaN(now.scale.max)).toBe(true);
    });

    it('draws the control itself with the real component, on the question’s own scale', async () => {
      const { root, field, redraw } = draw(
        aRating(1, {
          ratingDisplay: 'NUMERIC',
          scale: { min: 0, max: 10, step: 1, minLabel: null, maxLabel: null },
        }),
      );

      expect(
        root.querySelectorAll(
          'app-question-view app-scale input[type="radio"]',
        ),
      ).toHaveLength(11);

      setNumber(field(`${KEY}:scale.max`), '7');
      await redraw();
      expect(
        root.querySelectorAll(
          'app-question-view app-scale input[type="radio"]',
        ),
      ).toHaveLength(8);
    });

    it('each rule’s message appears beside its setting once the person has tried to save, and the question is not valid until it is put right', async () => {
      const { root, field, store, errorAt, tried, redraw, saves } = draw();
      setNumber(field(`${KEY}:scale.min`), '0');
      setNumber(field(`${KEY}:scale.max`), '11');
      setNumber(field(`${KEY}:scale.step`), '3');
      await redraw();
      expect(root.querySelector('.field-error')).toBeNull();

      await tried();

      expect(saves).toEqual([]);
      expect(errorAt(`${KEY}:scale.min`)).toBe(
        'Stars start at 1. Set the lowest value to 1, or choose another display.',
      );
      expect(errorAt(`${KEY}:scale.max`)).toBe(
        'Enter a whole number above the lowest value and no greater than 10.',
      );
      expect(errorAt(`${KEY}:scale.step`)).toBe(
        'Enter a whole number of at least 1 that divides the range exactly.',
      );
      expect(field(`${KEY}:scale.max`).getAttribute('aria-invalid')).toBe(
        'true',
      );
      expect(store.stepStates().questions.valid).toBe(false);

      setNumber(field(`${KEY}:scale.min`), '1');
      setNumber(field(`${KEY}:scale.max`), '7');
      setNumber(field(`${KEY}:scale.step`), '1');
      await redraw();

      expect(root.querySelector('.field-error')).toBeNull();
      expect(store.stepStates().questions.valid).toBe(true);
    });
  });

  describe('a multiple-choice question', () => {
    it('lists the options as labelled fields in order, each with its moves and "Remove", named for the option', () => {
      const { root } = draw(aChoice(1));
      const options = Array.from(
        root.querySelectorAll<HTMLElement>('ol.options > li'),
      );

      expect(
        options.map((option) => found<HTMLInputElement>(option, 'input').value),
      ).toEqual(['Rarely', 'Often', 'Always']);
      expect(
        said(
          root.querySelector(`label[for="${found(options[1], 'input').id}"]`),
        ),
      ).toBe('Option 2');
      expect(allSaid(options[1], 'button')).toEqual([
        'Move up',
        'Move down',
        'Remove',
      ]);
      expect(control(options[1], 'Remove').getAttribute('aria-label')).toBe(
        'Remove option 2',
      );
      expect(control(options[1], 'Move up').getAttribute('aria-label')).toBe(
        'Move up, option 2',
      );
    });

    it('adds an option, with focus in its field, and allows several choices through the design system’s switch', async () => {
      const { root, current, redraw } = draw(aChoice(1));

      control(root, 'Add option').click();
      await redraw();
      const added = found<HTMLInputElement>(
        root,
        'ol.options > li:last-child input',
      );
      expect(document.activeElement).toBe(added);
      type(added, 'Never');
      found<HTMLButtonElement>(root, '.several button[role="switch"]').click();
      await redraw();

      const now = current();
      expect(
        now.type === 'MCQ' && now.options.map((option) => option.text),
      ).toEqual(['Rarely', 'Often', 'Always', 'Never']);
      expect(now.type === 'MCQ' && now.allowsMultiple).toBe(true);
      expect(said(root.querySelector('.several .switch-label'))).toBe(
        'Allow several choices',
      );
    });

    it('removes the first option, rewords the second and moves the third to first place; the two keep their identifiers', async () => {
      const { root, current, redraw } = draw(aChoice(1));
      const before = aChoice(1).options;
      const option = (at: number) =>
        found<HTMLElement>(root, `ol.options > li:nth-child(${at})`);

      control(option(1), 'Remove').click();
      await redraw();
      type(found<HTMLInputElement>(option(1), 'input'), 'Most of the time');
      await redraw();
      control(option(2), 'Move up').click();
      await redraw();

      const now = current();
      expect(
        now.type === 'MCQ' && now.options.map(({ id, text }) => ({ id, text })),
      ).toEqual([
        { id: before[2].id, text: 'Always' },
        { id: before[1].id, text: 'Most of the time' },
      ]);
    });

    it('one option, an option with no text and two alike: each message beside what it is about, once tried', async () => {
      const one = draw(aChoice(1, { options: [aChoice(1).options[0]] }));
      await one.tried();
      expect(one.errorAt(`${KEY}:options`)).toBe(
        'Add options until there are at least 2.',
      );

      const [first, second, third] = aChoice(1).options;
      const alike = draw(
        aChoice(1, {
          options: [
            first,
            { ...second, text: ' rarely ' },
            { ...third, text: '' },
          ],
        }),
      );
      await alike.tried();
      expect(alike.errorAt(`${second.id}:text`)).toBe(
        'This option is the same as another. Reword one of them.',
      );
      expect(alike.errorAt(`${third.id}:text`)).toBe(
        'Enter the text of this option.',
      );
      expect(alike.store.stepStates().questions.valid).toBe(false);
    });
  });

  it('a question just added says what it needs beside each field, once the person has tried to move on', async () => {
    const { errorAt, field, tried } = draw(
      aText(1, { title: '', text: ' ', category: '' }),
    );

    await tried();

    expect(errorAt(`${KEY}:title`)).toBe('Enter a title for this question.');
    expect(errorAt(`${KEY}:text`)).toBe('Enter the question text.');
    expect(errorAt(`${KEY}:category`)).toBe('Enter a category.');
    expect(field(`${KEY}:title`).getAttribute('aria-describedby')).toBeTruthy();
  });

  it('has no control for a file question, conditions, a question bank or rich text', () => {
    const { root, field } = draw();

    expect(
      allSaid(field<HTMLSelectElement>(`${KEY}:type`), 'option'),
    ).not.toContain('File');
    // The one file field is the question's own "Add picture", not a question type.
    const files = Array.from(root.querySelectorAll('input[type="file"], [contenteditable]'));
    expect(files.filter((element) => !element.closest('app-picture-editor'))).toEqual([]);
    expect(said(root)).not.toMatch(/condition|question bank|rich text/i);
  });

  describe('the question’s pictures', () => {
    it('a saved question offers "Add picture", named for the question', () => {
      const { root } = draw();

      expect(
        found(root, 'app-picture-editor input.picker').getAttribute('aria-label'),
      ).toBe('Add picture to question 1, Question 1');
    });

    it('offers no pictures at all in a workspace of the platform, saved or not, and never calls it a demonstration', () => {
      setBackendMode('platform');
      try {
        const { root, fixture, current } = draw();
        expect(root.querySelector('app-picture-editor')).toBeNull();
        fixture.componentRef.setInput('question', {
          ...current(),
          id: undefined,
        } as DraftQuestion);
        fixture.detectChanges();
        expect(root.querySelector('app-picture-editor')).toBeNull();
        expect(said(root)).not.toMatch(/picture|demonstration/i);
      } finally {
        clearBackendMode();
      }
    });

    it('a question not saved yet says to save it first', () => {
      const { root, fixture, current } = draw();
      const unsaved = { ...current(), id: undefined } as DraftQuestion;
      fixture.componentRef.setInput('question', unsaved);
      fixture.detectChanges();

      expect(said(root.querySelector('app-picture-editor app-callout'))).toBe(
        'Save the question first to add pictures.',
      );
    });
  });
});
