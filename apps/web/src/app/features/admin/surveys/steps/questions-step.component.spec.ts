import type {
  QuestionId,
  SectionId,
  SurveyDetail,
  SurveyImage,
  SurveyImageId,
} from '@orbit360/contract';
import { aPicture } from '../../../../shared/ui/survey-images/testing';
import { changeQuestion } from '../draft/draft-edits';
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
  aChoice,
  aDefinition,
  aDetail,
  aRating,
  aSection,
  aText,
  anId,
} from '../testing/survey.testing';
import { aPicturesApi } from '../images/survey-images.testing';
import { QuestionsStepComponent } from './questions-step.component';

const [A, B] = [anId<SectionId>(1), anId<SectionId>(2)];
const [Q1, Q2, Q3] = [
  anId<QuestionId>(101),
  anId<QuestionId>(102),
  anId<QuestionId>(103),
];

/** Section A with three questions, section B with one, section C with none. */
const stored = () =>
  aDetail({
    definition: aDefinition({
      sections: [
        aSection(1, {
          name: 'Working with others',
          questions: [
            aRating(101, { title: 'Listens' }),
            aChoice(102, { title: 'Shares', isRequired: false }),
            aText(103, { title: 'In your words' }),
          ],
        }),
        aSection(2, { name: 'Leading people' }),
        aSection(3, { name: 'Deciding', questions: [] }),
      ],
    }),
  });

function draw(
  detail: SurveyDetail = stored(),
  pictures: readonly SurveyImage[] = [],
) {
  const setUp = aStoreSetUp();
  let store!: SurveyDraftStore;
  const fixture = render(
    QuestionsStepComponent,
    {},
    [
      ...setUp.providers,
      aPicturesApi(pictures).provider,
    ],
    () => (store = setUp.opened(detail)),
  );
  const root = fixture.nativeElement as HTMLElement;
  const questions = () =>
    Array.from(root.querySelectorAll<HTMLElement>('ol.questions > li.q'));
  return {
    ...setUp,
    fixture,
    root,
    store,
    questions,
    sectionButtons: () =>
      Array.from(
        root.querySelectorAll<HTMLButtonElement>('nav.sections button'),
      ),
    select: (at: number) =>
      found<HTMLButtonElement>(questions()[at], 'button.pick'),
    inspector: () => root.querySelector<HTMLElement>('app-question-inspector'),
    keys: (section = 0) =>
      store.draft().sections[section].questions.map((question) => question.key),
    async press(element: HTMLElement) {
      element.click();
      await settle(fixture);
    },
  };
}

describe('QuestionsStepComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('opens with its plain name as the page’s heading', () => {
    const { root } = draw();

    expect(said(root.querySelector('h1'))).toBe('Questions');
    expect(said(root.querySelector('.step-count'))).toBe('Step 3 of 4');
  });

  describe('the three panels', () => {
    it('lists the sections as buttons, each with its position, its name and its count, the one shown marked as current', () => {
      const { root, sectionButtons } = draw();

      expect(found(root, 'nav.sections').getAttribute('aria-label')).toBe(
        'Sections',
      );
      expect(
        sectionButtons().map((button) => allSaid(button, '.n, .t, .s')),
      ).toEqual([
        ['1', 'Working with others', '3 questions'],
        ['2', 'Leading people', '1 question'],
        ['3', 'Deciding', 'No questions yet'],
      ]);
      expect(
        sectionButtons().map((button) => button.getAttribute('aria-current')),
      ).toEqual(['true', null, null]);
    });

    it('lists the questions of the section shown as buttons, each with its position, title, and its type, category and required mark as pills', () => {
      const { root, questions, select } = draw();

      expect(said(root.querySelector('.panel-head'))).toBe(
        'Working with others',
      );
      expect(
        questions().map((_, at) => allSaid(select(at), '.n, .t, .pill')),
      ).toEqual([
        ['1', 'Listens', 'Rating, 1 to 5', 'Communication', 'Required'],
        ['2', 'Shares', 'Multiple choice', 'Teamwork', 'Optional'],
        ['3', 'In your words', 'Text', 'In your words', 'Optional'],
      ]);
      expect(select(0).tagName).toBe('BUTTON');
    });

    it('gives each question "Move up", "Move down" and "Remove", always there, named for the question', () => {
      const { questions } = draw();

      expect(allSaid(questions()[1], '.acts button')).toEqual([
        'Move up',
        'Move down',
        'Remove',
      ]);
      expect(control(questions()[1], 'Remove').getAttribute('aria-label')).toBe(
        'Remove question 2, Shares',
      );
      expect(
        control(questions()[1], 'Move up').getAttribute('aria-label'),
      ).toBe('Move up, question 2, Shares');
    });

    it('shows no inspector until a question is selected, and says how to open one', () => {
      const { root, inspector } = draw();

      expect(inspector()).toBeNull();
      expect(said(root.querySelector('.no-selection'))).toBe(
        'Select a question to edit it.',
      );
    });

    it('selecting a question is a press on its button, which opens its inspector directly after it and says that it is open', async () => {
      const { questions, select, inspector, press } = draw();

      await press(select(1));

      expect(select(1).getAttribute('aria-expanded')).toBe('true');
      expect(select(0).getAttribute('aria-expanded')).toBe('false');
      expect(questions()[1].nextElementSibling?.contains(inspector())).toBe(
        true,
      );
      expect(
        found<HTMLInputElement>(
          inspector() as HTMLElement,
          `[data-at="${Q2}:title"] input`,
        ).value,
      ).toBe('Shares');
      expect(
        found(inspector()?.parentElement as HTMLElement, 'h3, h2').textContent,
      ).toContain('Question 2');
    });

    it('a second press on the selected question closes its inspector', async () => {
      const { select, inspector, press } = draw();

      await press(select(1));
      await press(select(1));

      expect(inspector()).toBeNull();
      expect(select(1).getAttribute('aria-expanded')).toBe('false');
    });
  });

  describe('switching section', () => {
    it('a press on a section’s button shows that section’s questions', async () => {
      const { root, sectionButtons, questions, press } = draw();

      await press(sectionButtons()[1]);

      expect(said(root.querySelector('.panel-head'))).toBe('Leading people');
      expect(questions()).toHaveLength(1);
      expect(
        sectionButtons().map((button) => button.getAttribute('aria-current')),
      ).toEqual([null, 'true', null]);
    });

    it('a section with no question says so, and offers to add one', async () => {
      const { root, sectionButtons, questions, press } = draw();

      await press(sectionButtons()[2]);

      expect(questions()).toHaveLength(0);
      expect(said(root.querySelector('.none'))).toBe(
        'No questions yet',
      );
      expect(control(root, 'Add question')).toBeTruthy();
    });

    it('in another section the inspector shows nothing of the question selected before; back in the first it shows that question again', async () => {
      const { sectionButtons, select, inspector, press } = draw();
      await press(select(1));

      await press(sectionButtons()[1]);
      expect(inspector()).toBeNull();

      await press(sectionButtons()[0]);
      expect(
        found<HTMLInputElement>(
          inspector() as HTMLElement,
          `[data-at="${Q2}:title"] input`,
        ).value,
      ).toBe('Shares');
    });
  });

  describe('adding, moving and removing', () => {
    it('"Add question" adds a required rating question to the section shown, selects it and puts focus in its title', async () => {
      const { root, store, questions, inspector, press } = draw();

      await press(control(root, 'Add question'));

      const added = store.draft().sections[0].questions[3];
      expect(added).toMatchObject({
        type: 'RATING',
        isRequired: true,
        ratingDisplay: 'STARS',
        title: '',
      });
      expect(questions()).toHaveLength(4);
      expect(said(questions()[3].querySelector('.t'))).toBe(
        'Untitled question',
      );
      const title = found<HTMLInputElement>(
        inspector() as HTMLElement,
        `[data-at="${added.key}:title"] input`,
      );
      expect(document.activeElement).toBe(title);
    });

    it('adds the question to the section shown, not to the first', async () => {
      const { root, sectionButtons, keys, press } = draw();

      await press(sectionButtons()[1]);
      await press(control(root, 'Add question'));

      expect(keys(1)).toHaveLength(2);
      expect(keys(0)).toEqual([Q1, Q2, Q3]);
    });

    it('"Move up" on the third question twice puts it first, and the numbers shown are positions', async () => {
      const { questions, keys, press } = draw();

      await press(control(questions()[2], 'Move up'));
      await press(control(questions()[1], 'Move up'));

      expect(keys()).toEqual([Q3, Q1, Q2]);
      expect(
        questions().map((question) => said(question.querySelector('.n'))),
      ).toEqual(['1', '2', '3']);
    });

    it('a move announces the new position and keeps focus on the moved question’s button', async () => {
      const { questions, press } = draw();
      control(questions()[2], 'Move up').focus();

      await press(control(questions()[2], 'Move up'));

      expect(said(questions()[1].querySelector('[role="status"]'))).toBe(
        'In your words moved to position 2 of 3.',
      );
      expect(document.activeElement).toBe(control(questions()[1], 'Move up'));
    });

    it('"Remove" removes the question from the working copy', async () => {
      const { questions, keys, press } = draw();

      await press(control(questions()[1], 'Remove'));

      expect(keys()).toEqual([Q1, Q3]);
    });

    it('removing the first question leaves the selected one selected, with its own properties shown', async () => {
      const { questions, select, inspector, press } = draw();
      await press(select(1));

      await press(control(questions()[0], 'Remove'));

      expect(select(0).getAttribute('aria-expanded')).toBe('true');
      expect(said(select(0).querySelector('.t'))).toBe('Shares');
      expect(
        found<HTMLInputElement>(
          inspector() as HTMLElement,
          `[data-at="${Q2}:title"] input`,
        ).value,
      ).toBe('Shares');
    });

    it('moving another question leaves the selected one selected', async () => {
      const { questions, inspector, select, press } = draw();
      await press(select(1));

      await press(control(questions()[2], 'Move up'));

      expect(
        found<HTMLInputElement>(
          inspector() as HTMLElement,
          `[data-at="${Q2}:title"] input`,
        ).value,
      ).toBe('Shares');
    });
  });

  describe('what is wrong, where it is', () => {
    it('a section with no question says that it needs one, once the person has tried to move on', async () => {
      const { fixture, root, store, sectionButtons, press } = draw();
      await press(sectionButtons()[2]);
      expect(root.querySelector('.field-error')).toBeNull();

      expect(await store.moveTo('questions', 'review')).toBe('questions');
      await settle(fixture);

      expect(said(root.querySelector('.main .field-error'))).toBe(
        'Add at least one question to this section.',
      );
      expect(said(sectionButtons()[2].querySelector('.s.bad'))).toBe(
        'Needs a question',
      );
    });

    it('marks the question that has something wrong, and its section, once the person has tried to move on', async () => {
      const { fixture, store, sectionButtons, select } = draw();
      store.edit(changeQuestion(Q2, { title: '', category: '' }));

      await store.moveTo('questions', 'review');
      await settle(fixture);

      expect(said(select(1).querySelector('.s.bad'))).toBe(
        '2 problems to fix',
      );
      expect(select(0).querySelector('.s.bad')).toBeNull();
      expect(said(sectionButtons()[0].querySelector('.s.bad'))).toBe(
        '1 question to fix',
      );
    });
  });

  it('shows a title that looks like markup exactly as typed', () => {
    const { root, select } = draw(
      aDetail({
        definition: aDefinition({
          sections: [
            aSection(1, {
              questions: [aRating(101, { title: '<b>Clear</b>' })],
            }),
          ],
        }),
      }),
    );

    expect(said(select(0).querySelector('.t'))).toBe('<b>Clear</b>');
    expect(root.querySelector('b')).toBeNull();
  });

  it('has no tab or control for a question bank, conditions, content blocks or a file question', () => {
    const { root } = draw();

    expect(root.querySelector('[role="tab"], input[type="file"]')).toBeNull();
    expect(said(root)).not.toMatch(
      /question bank|condition|content block|upload/i,
    );
  });

  it('shows a question’s pictures small on its card, read only, outside its button', () => {
    const picture = aPicture({
      id: anId<SurveyImageId>(701),
      kind: 'QUESTION',
      itemId: Q2,
      altText: 'The four quadrants',
    });
    const { questions } = draw(stored(), [picture]);

    expect(questions()[0].querySelector('app-survey-images')).toBeNull();
    const shown = found(questions()[1], 'app-survey-images.q-pictures');
    expect(shown.classList.contains('small')).toBe(true);
    expect(found(shown, 'img').getAttribute('alt')).toBe('The four quadrants');
    expect(shown.closest('button')).toBeNull();
  });

    it('marks what the workspace’s summary leads to: each section’s button and each question’s button', () => {
    const { root } = draw();

    expect(root.querySelector(`nav.sections [id="item-${B}"]`)).not.toBeNull();
    expect(root.querySelector(`ol.questions [id="item-${Q1}"]`)).not.toBeNull();
    expect(root.querySelector(`[id="item-${A}"]`)).not.toBeNull();
  });
});
