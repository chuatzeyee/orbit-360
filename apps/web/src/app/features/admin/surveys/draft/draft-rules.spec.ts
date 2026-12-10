import {
  type QuestionId,
  type RatingDisplay,
  type RatingScale,
  type SectionId,
  SURVEY_LIMITS,
} from '@orbit360/contract';
import {
  aChoice,
  aDefinition,
  aRating,
  aSection,
  anId,
} from '../testing/survey.testing';
import {
  addOption,
  addQuestion,
  addSection,
  changeOption,
  changeQuestion,
  changeRating,
  changeSection,
  setDetails,
} from './draft-edits';
import { type SurveyDraft, emptyDraft, fromDefinition } from './draft-model';
import {
  type Problem,
  problemsOf,
  stepStatesOf,
  whereOfPath,
} from './draft-rules';

const L = SURVEY_LIMITS;
const A = anId<SectionId>(1);
const RATING = anId<QuestionId>(101);
const CHOICE = anId<QuestionId>(102);
const letters = (count: number) => 'x'.repeat(count);

/** A complete, valid draft: two sections, a rating question, a multiple-choice question and a text question. */
const valid = (): SurveyDraft => fromDefinition(aDefinition());

const at = (problems: readonly Problem[], key: string, field: string) =>
  problems.filter((problem) => problem.key === key && problem.field === field);

/** The problems of the one rating question once its scale and display are set so. */
function scaleProblems(
  scale: Partial<RatingScale>,
  ratingDisplay: RatingDisplay = 'NUMERIC',
): readonly Problem[] {
  return problemsOf(
    changeRating(RATING, { ...scale, ratingDisplay })(valid()),
  ).filter((problem) => problem.key === RATING);
}

describe('the wizard’s own rules, with the numbers of SURVEY_LIMITS', () => {
  it('finds nothing wrong with a complete, valid draft', () => {
    expect(problemsOf(valid())).toEqual([]);
  });

  describe('details', () => {
    it('a title that is empty or made only of spaces is needed, on the Details step, and stops a save', () => {
      for (const title of ['', '   ']) {
        const [problem] = at(
          problemsOf(setDetails({ title })(valid())),
          'survey',
          'title',
        );

        expect(problem).toMatchObject({
          step: 'details',
          blocksSave: true,
          message: 'Enter a title for the survey.',
        });
      }
    });

    it('accepts a title at its limit and refuses one beyond it, counting after surrounding spaces are removed', () => {
      expect(
        problemsOf(
          setDetails({ title: ` ${letters(L.titleMaxLength)} ` })(valid()),
        ),
      ).toEqual([]);
      expect(
        at(
          problemsOf(
            setDetails({ title: letters(L.titleMaxLength + 1) })(valid()),
          ),
          'survey',
          'title',
        )[0].message,
      ).toBe('Shorten the title to 500 characters or fewer.');
    });

    it('accepts a description at its limit, and none at all, and refuses one beyond it', () => {
      expect(
        problemsOf(
          setDetails({ description: letters(L.descriptionMaxLength) })(valid()),
        ),
      ).toEqual([]);
      expect(problemsOf(setDetails({ description: null })(valid()))).toEqual(
        [],
      );
      expect(
        at(
          problemsOf(
            setDetails({ description: letters(L.descriptionMaxLength + 1) })(
              valid(),
            ),
          ),
          'survey',
          'description',
        )[0].message,
      ).toBe('Shorten the description to 2,000 characters or fewer.');
    });
  });

  describe('sections', () => {
    it('a section with no name needs one, and the message says which section', () => {
      const [problem] = at(
        problemsOf(changeSection(A, { name: ' ' })(valid())),
        A,
        'name',
      );

      expect(problem).toMatchObject({
        step: 'sections',
        blocksSave: true,
        where: 'Section 1',
        message: 'Enter a name for this section.',
      });
    });

    it('accepts a section name and description at their limits and refuses each beyond', () => {
      const atLimit = changeSection(A, {
        name: letters(L.sectionNameMaxLength),
        description: letters(L.sectionDescriptionMaxLength),
      })(valid());
      const beyond = changeSection(A, {
        name: letters(L.sectionNameMaxLength + 1),
        description: letters(L.sectionDescriptionMaxLength + 1),
      })(valid());

      expect(problemsOf(atLimit)).toEqual([]);
      expect(at(problemsOf(beyond), A, 'name')).toHaveLength(1);
      expect(at(problemsOf(beyond), A, 'description')).toHaveLength(1);
    });

    it('accepts 20 sections and refuses 21', () => {
      const sections = (count: number) =>
        fromDefinition(
          aDefinition({
            sections: Array.from({ length: count }, (_, index) =>
              aSection(index + 1),
            ),
          }),
        );

      expect(problemsOf(sections(L.maxSections))).toEqual([]);
      expect(
        at(problemsOf(sections(L.maxSections + 1)), 'survey', 'sections')[0],
      ).toMatchObject({
        step: 'sections',
        blocksSave: true,
        message: 'A survey can have at most 20 sections. Remove one or more.',
      });
    });
  });

  describe('questions', () => {
    it('a question just added has no title, question text or category, and each is needed', () => {
      const problems = problemsOf(addQuestion(A, 'new-q')(valid())).filter(
        (problem) => problem.key === 'new-q',
      );

      expect(problems.map(({ field, message }) => [field, message])).toEqual([
        ['title', 'Enter a title for this question.'],
        ['text', 'Enter the question text.'],
        ['category', 'Enter a category.'],
      ]);
      expect(
        problems.every(
          (problem) => problem.step === 'questions' && problem.blocksSave,
        ),
      ).toBe(true);
      expect(problems[0]).toMatchObject({
        where: 'Working with others, question 3',
        sectionKey: A,
        questionKey: 'new-q',
      });
    });

    it('accepts every text of a question at its limit and refuses each beyond', () => {
      const withTexts = (extra: number) =>
        changeQuestion(RATING, {
          title: letters(L.questionTitleMaxLength + extra),
          text: letters(L.questionTextMaxLength + extra),
          selfText: letters(L.selfTextMaxLength + extra),
          category: letters(L.categoryMaxLength + extra),
        })(valid());

      expect(problemsOf(withTexts(0))).toEqual([]);
      expect(problemsOf(withTexts(1)).map((problem) => problem.field)).toEqual([
        'title',
        'text',
        'selfText',
        'category',
      ]);
    });

    it(`accepts ${L.maxQuestions} questions across the sections and refuses ${L.maxQuestions + 1}`, () => {
      const questions = (count: number) =>
        fromDefinition(
          aDefinition({
            sections: [
              aSection(1, {
                questions: Array.from({ length: count }, (_, index) =>
                  aRating(index + 1),
                ),
              }),
            ],
          }),
        );

      expect(problemsOf(questions(L.maxQuestions))).toEqual([]);
      expect(
        at(problemsOf(questions(L.maxQuestions + 1)), 'survey', 'questions')[0],
      ).toMatchObject({
        step: 'questions',
        blocksSave: true,
        message: `A survey can have at most ${L.maxQuestions} questions. Remove one or more.`,
      });
    });
  });

  describe('rating scales', () => {
    it('accepts stars from 1 to 5, numbered buttons from 0 to 10 and a slider from 1 to 7', () => {
      expect(scaleProblems({ min: 1, max: 5, step: 1 }, 'STARS')).toEqual([]);
      expect(
        scaleProblems(
          { min: L.scaleMinLowest, max: L.scaleMaxHighest, step: 1 },
          'NUMERIC',
        ),
      ).toEqual([]);
      expect(scaleProblems({ min: 1, max: 7, step: 1 }, 'SLIDER')).toEqual([]);
      expect(
        scaleProblems({
          min: L.scaleMinHighest,
          max: L.scaleMaxHighest,
          step: 1,
        }),
      ).toEqual([]);
    });

    it('the lowest value is a whole number from 0 to 9', () => {
      for (const min of [
        L.scaleMinLowest - 1,
        L.scaleMinHighest + 1,
        1.5,
        Number.NaN,
      ]) {
        expect(
          scaleProblems({ min, max: 10 }).map((problem) => problem.field),
        ).toContain('scale.min');
      }
      expect(scaleProblems({ min: -1 })[0].message).toBe(
        'Enter a whole number from 0 to 9 as the lowest value.',
      );
    });

    it('the highest value is a whole number above the lowest and no greater than 10', () => {
      for (const max of [3, 2, L.scaleMaxHighest + 1, 4.5, Number.NaN]) {
        expect(
          scaleProblems({ min: 3, max }).map((problem) => problem.field),
        ).toContain('scale.max');
      }
      expect(scaleProblems({ min: 3, max: 3 })[0].message).toBe(
        'Enter a whole number above the lowest value and no greater than 10.',
      );
    });

    it('the step is a whole number of at least 1 that divides the range exactly', () => {
      expect(scaleProblems({ min: 0, max: 10, step: 2 })).toEqual([]);
      expect(scaleProblems({ min: 0, max: 10, step: 5 })).toEqual([]);
      for (const step of [L.scaleStepLowest - 1, 3, 1.5, Number.NaN]) {
        expect(
          scaleProblems({ min: 0, max: 10, step }).map(
            (problem) => problem.field,
          ),
        ).toEqual(['scale.step']);
      }
      expect(scaleProblems({ min: 0, max: 10, step: 3 })[0].message).toBe(
        'Enter a whole number of at least 1 that divides the range exactly.',
      );
    });

    it('stars need a lowest value of 1 and a step of 1, because no stars cannot be told from no answer', () => {
      expect(
        scaleProblems({ min: 0, max: 5, step: 1 }, 'STARS').map(
          ({ field, message }) => [field, message],
        ),
      ).toEqual([
        [
          'scale.min',
          'Stars start at 1. Set the lowest value to 1, or choose another display.',
        ],
      ]);
      expect(
        scaleProblems({ min: 1, max: 5, step: 2 }, 'STARS').map(
          ({ field, message }) => [field, message],
        ),
      ).toEqual([
        [
          'scale.step',
          'Stars go up one at a time. Set the step to 1, or choose another display.',
        ],
      ]);
    });

    it('accepts a label at each end at its limit and refuses one beyond', () => {
      expect(
        scaleProblems({
          minLabel: letters(L.scaleLabelMaxLength),
          maxLabel: letters(L.scaleLabelMaxLength),
        }),
      ).toEqual([]);
      expect(
        scaleProblems({
          minLabel: letters(L.scaleLabelMaxLength + 1),
          maxLabel: letters(L.scaleLabelMaxLength + 1),
        }).map((problem) => problem.field),
      ).toEqual(['scale.minLabel', 'scale.maxLabel']);
    });
  });

  describe('multiple-choice questions', () => {
    const withOptions = (texts: readonly string[]) =>
      fromDefinition(
        aDefinition({
          sections: [
            aSection(1, {
              questions: [
                aChoice(102, {
                  options: texts.map((text, index) => ({
                    id: anId(1000 + index),
                    text,
                  })),
                }),
              ],
            }),
          ],
        }),
      );
    const optionKey = (index: number) => anId<string>(1000 + index);

    it('needs at least 2 options', () => {
      expect(problemsOf(withOptions(['Rarely', 'Often']))).toEqual([]);
      expect(
        at(problemsOf(withOptions(['Rarely'])), CHOICE, 'options')[0],
      ).toMatchObject({
        blocksSave: true,
        message: 'Add options until there are at least 2.',
      });
    });

    it('accepts 10 options and refuses 11', () => {
      const many = (count: number) =>
        Array.from({ length: count }, (_, index) => `Option ${index + 1}`);

      expect(problemsOf(withOptions(many(L.maxOptions)))).toEqual([]);
      expect(
        at(
          problemsOf(withOptions(many(L.maxOptions + 1))),
          CHOICE,
          'options',
        )[0].message,
      ).toBe('A question can have at most 10 options. Remove one or more.');
    });

    it('every option needs its text, within its limit', () => {
      expect(
        problemsOf(withOptions(['Rarely', letters(L.optionTextMaxLength)])),
      ).toEqual([]);
      expect(
        at(problemsOf(withOptions(['Rarely', '  '])), optionKey(1), 'text')[0],
      ).toMatchObject({
        message: 'Enter the text of this option.',
        where: 'Section 1, question 1, option 2',
        questionKey: CHOICE,
      });
      expect(
        at(
          problemsOf(
            withOptions(['Rarely', letters(L.optionTextMaxLength + 1)]),
          ),
          optionKey(1),
          'text',
        )[0].message,
      ).toBe('Shorten the option to 200 characters or fewer.');
    });

    it('the texts of one question differ, whatever the letter case or the spaces round them', () => {
      const problems = problemsOf(withOptions(['Often', 'Rarely', ' often ']));

      expect(at(problems, optionKey(2), 'text')[0].message).toBe(
        'This option is the same as another. Reword one of them.',
      );
      expect(at(problems, optionKey(0), 'text')).toEqual([]);
    });

    it('an option added and given its text of its own is no problem', () => {
      const draft = changeOption(
        'o-1',
        'Yes',
      )(addOption(CHOICE, 'o-1')(valid()));

      expect(problemsOf(draft)).toEqual([]);
    });
  });

  describe('valid is not complete', () => {
    it('a draft with no section can be saved, and is not complete', () => {
      const problems = problemsOf(
        setDetails({ title: 'Team 360' })(emptyDraft()),
      );

      expect(problems).toEqual([
        expect.objectContaining({
          step: 'sections',
          key: 'survey',
          field: 'sections',
          blocksSave: false,
          message: 'Add at least one section.',
        }),
      ]);
    });

    it('a section with no question can be saved, and the Questions step says that it needs one', () => {
      const draft = changeSection('new-s', { name: 'Leading people' })(
        addSection('new-s')(valid()),
      );

      expect(problemsOf(draft)).toEqual([
        expect.objectContaining({
          step: 'questions',
          key: 'new-s',
          field: 'questions',
          blocksSave: false,
          where: 'Leading people',
          message: 'Add at least one question to this section.',
        }),
      ]);
    });
  });

  describe('the state of each step, in the words the stepper shows', () => {
    const states = (draft: SurveyDraft) =>
      stepStatesOf(draft, problemsOf(draft));

    it('a new survey: nothing started, and Review opens after the other steps', () => {
      expect(states(emptyDraft())).toEqual({
        details: { valid: false, state: 'todo', note: 'Not started' },
        sections: { valid: false, state: 'todo', note: 'Not started' },
        questions: { valid: false, state: 'todo', note: 'Not started' },
        review: {
          valid: false,
          state: 'todo',
          note: 'Opens after the other steps',
        },
      });
    });

    it('a complete draft: every step done, with its count, and Review ready', () => {
      expect(states(valid())).toEqual({
        details: { valid: true, state: 'done', note: 'Complete' },
        sections: { valid: true, state: 'done', note: '2 sections' },
        questions: { valid: true, state: 'done', note: '3 questions' },
        review: { valid: true, state: 'todo', note: 'Ready to review' },
      });
    });

    it('counts one section and one question in the singular', () => {
      const draft = fromDefinition(aDefinition({ sections: [aSection(1)] }));

      expect(states(draft).sections.note).toBe('1 section');
      expect(states(draft).questions.note).toBe('1 question');
    });

    it('a section with no name: the Sections step has an error, in words, and is not valid', () => {
      expect(states(changeSection(A, { name: '' })(valid())).sections).toEqual({
        valid: false,
        state: 'error',
        note: '1 section needs a name',
      });
    });

    it('questions that need a title are counted in the plan’s own words', () => {
      const draft = [addQuestion(A, 'q-1'), addQuestion(A, 'q-2')].reduce(
        (copy, edit) =>
          changeQuestion('q-1', { text: 'x', category: 'x' })(
            changeQuestion('q-2', { text: 'x', category: 'x' })(edit(copy)),
          ),
        valid(),
      );

      expect(states(draft).questions).toEqual({
        valid: false,
        state: 'error',
        note: '2 questions need a title',
      });
    });

    it('questions with other things wrong are counted as needing attention', () => {
      expect(states(addQuestion(A, 'q-1')(valid())).questions.note).toBe(
        '1 question needs attention',
      );
    });

    it('a section with no question keeps the Questions step from being valid, and says so', () => {
      const draft = changeSection('new-s', { name: 'Leading people' })(
        addSection('new-s')(valid()),
      );

      expect(states(draft).questions).toEqual({
        valid: false,
        state: 'error',
        note: '1 section has no questions',
      });
      expect(states(draft).review.valid).toBe(false);
    });

    it('a title that is needed, once something else has been entered, is an error of the Details step', () => {
      expect(states(setDetails({ title: '' })(valid())).details).toEqual({
        valid: false,
        state: 'error',
        note: 'Needs a title',
      });
    });
  });

  describe('whereOfPath: a path of the server’s, in words', () => {
    it('names the section, the question and the option by their positions, counted from 1', () => {
      expect(whereOfPath('sections.2.questions.0.title')).toBe(
        'Section 3, question 1',
      );
      expect(whereOfPath('sections.0.questions.1.options.2.text')).toBe(
        'Section 1, question 2, option 3',
      );
      expect(whereOfPath('sections.4.name')).toBe('Section 5');
    });

    it('takes a path that names no item as the survey’s own', () => {
      expect(whereOfPath('title')).toBe('The survey');
    });
  });
});
