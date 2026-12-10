import type { OptionId, QuestionId, SectionId } from '@orbit360/contract';
import {
  aChoice,
  aDefinition,
  aRating,
  aSection,
  anId,
} from '../testing/survey.testing';
import {
  type Edit,
  addOption,
  addQuestion,
  addSection,
  changeOption,
  changeQuestion,
  changeQuestionType,
  changeRating,
  changeSection,
  moveOption,
  moveQuestion,
  moveSection,
  removeOption,
  removeQuestion,
  removeSection,
  setAllowsMultiple,
  setDetails,
} from './draft-edits';
import {
  type DraftQuestion,
  type SurveyDraft,
  fromDefinition,
} from './draft-model';

const [A, B, C] = [anId<SectionId>(1), anId<SectionId>(2), anId<SectionId>(3)];
const [Q1, Q2, Q3] = [
  anId<QuestionId>(101),
  anId<QuestionId>(102),
  anId<QuestionId>(103),
];
const CHOICE = anId<QuestionId>(104);
const [O1, O2, O3] = [
  anId<OptionId>(1041),
  anId<OptionId>(1042),
  anId<OptionId>(1043),
];

/** Sections A, B and C; A holds three rating questions and a multiple-choice question. */
function stored(): SurveyDraft {
  return fromDefinition(
    aDefinition({
      sections: [
        aSection(1, {
          name: 'A',
          questions: [aRating(101), aRating(102), aRating(103), aChoice(104)],
        }),
        aSection(2, { name: 'B' }),
        aSection(3, { name: 'C' }),
      ],
    }),
  );
}

const names = (draft: SurveyDraft) =>
  draft.sections.map((section) => section.name);
const keysOf = (draft: SurveyDraft, section = 0) =>
  draft.sections[section].questions.map((question) => question.key);
const questionOf = (draft: SurveyDraft, key: string): DraftQuestion => {
  const found = draft.sections
    .flatMap((section) => section.questions)
    .find((question) => question.key === key);
  if (!found) throw new Error(`no question ${key}`);
  return found;
};
const optionsOf = (draft: SurveyDraft, key: string) => {
  const question = questionOf(draft, key);
  return question.type === 'MCQ' ? question.options : [];
};

describe('the edits an author can make', () => {
  it('no edit changes the working copy it is given', () => {
    const edits: Edit[] = [
      setDetails({ title: 'Other' }),
      addSection('k'),
      changeSection(A, { name: 'Renamed' }),
      removeSection(B),
      moveSection(C, -1),
      addQuestion(A, 'k'),
      changeQuestion(Q1, { isRequired: false }),
      changeRating(Q1, { max: 7 }),
      changeQuestionType(Q1, 'MCQ'),
      removeQuestion(Q2),
      moveQuestion(Q3, -1),
      addOption(CHOICE, 'k'),
      changeOption(O1, 'Never'),
      removeOption(O2),
      moveOption(O3, -1),
      setAllowsMultiple(CHOICE, true),
    ];

    for (const edit of edits) {
      const before = stored();
      const frozen = JSON.stringify(before);

      const after = edit(before);

      expect(JSON.stringify(before)).toBe(frozen);
      expect(after).not.toBe(before);
    }
  });

  describe('details', () => {
    it('changes only the detail named', () => {
      const after = setDetails({ displayMode: 'ALL_AT_ONCE' })(stored());

      expect(after).toEqual({ ...stored(), displayMode: 'ALL_AT_ONCE' });
    });
  });

  describe('sections', () => {
    it('adds a section at the end, with no name, no description and no question', () => {
      const after = addSection('new-1')(stored());

      expect(after.sections.at(-1)).toEqual({
        key: 'new-1',
        name: '',
        description: null,
        questions: [],
      });
    });

    it('changes the name and the description of one section and of no other', () => {
      const after = changeSection(B, {
        description: 'How people work together.',
      })(changeSection(B, { name: 'Teamwork' })(stored()));

      expect(after.sections[1]).toMatchObject({
        name: 'Teamwork',
        description: 'How people work together.',
      });
      expect(after.sections[0]).toEqual(stored().sections[0]);
    });

    it('moves C above B and then above A; the order of the list is the order raters see', () => {
      expect(names(moveSection(C, -1)(moveSection(C, -1)(stored())))).toEqual([
        'C',
        'A',
        'B',
      ]);
    });

    it('leaves the first where it is when moved up, and the last when moved down', () => {
      expect(names(moveSection(A, -1)(stored()))).toEqual(['A', 'B', 'C']);
      expect(names(moveSection(C, 1)(stored()))).toEqual(['A', 'B', 'C']);
    });

    it('removes a section together with its questions', () => {
      const after = removeSection(A)(stored());

      expect(names(after)).toEqual(['B', 'C']);
      expect(
        after.sections.flatMap((section) =>
          section.questions.map((question) => question.key),
        ),
      ).not.toContain(Q1);
    });
  });

  describe('questions', () => {
    it('a question just added is a required rating question, stars from 1 to 5 in steps of 1, with no labels', () => {
      const added = questionOf(addQuestion(B, 'new-q')(stored()), 'new-q');

      expect(added).toEqual({
        key: 'new-q',
        type: 'RATING',
        title: '',
        text: '',
        selfText: null,
        category: '',
        isRequired: true,
        scale: { min: 1, max: 5, step: 1, minLabel: null, maxLabel: null },
        ratingDisplay: 'STARS',
      });
    });

    it('adds a question at the end of its own section', () => {
      expect(keysOf(addQuestion(A, 'new-q')(stored()))).toEqual([
        Q1,
        Q2,
        Q3,
        CHOICE,
        'new-q',
      ]);
    });

    it('moves the third question of A to first place', () => {
      expect(
        keysOf(moveQuestion(Q3, -1)(moveQuestion(Q3, -1)(stored()))),
      ).toEqual([Q3, Q1, Q2, CHOICE]);
    });

    it('removes one question and leaves the others in their order', () => {
      expect(keysOf(removeQuestion(Q2)(stored()))).toEqual([Q1, Q3, CHOICE]);
    });

    it('changes the wording, the category and the required mark of one question', () => {
      const after = changeQuestion(Q1, {
        text: 'Communicates clearly',
        selfText: 'I communicate clearly',
        isRequired: false,
      })(stored());

      expect(questionOf(after, Q1)).toMatchObject({
        text: 'Communicates clearly',
        selfText: 'I communicate clearly',
        isRequired: false,
        title: 'Question 101',
      });
      expect(questionOf(after, Q2)).toEqual(questionOf(stored(), Q2));
    });

    it('changes the scale, its labels and the display of a rating question', () => {
      const after = changeRating(Q1, {
        min: 0,
        max: 10,
        minLabel: 'Not at all',
        ratingDisplay: 'NUMERIC',
      })(stored());

      expect(questionOf(after, Q1)).toMatchObject({
        scale: {
          min: 0,
          max: 10,
          step: 1,
          minLabel: 'Not at all',
          maxLabel: null,
        },
        ratingDisplay: 'NUMERIC',
      });
    });

    it('gives a question that is not a rating no scale', () => {
      expect(
        questionOf(changeRating(CHOICE, { max: 7 })(stored()), CHOICE),
      ).toEqual(questionOf(stored(), CHOICE));
    });
  });

  describe('a change of type', () => {
    it('from multiple choice to rating: the starting scale, no options, and everything every question has kept', () => {
      const before = questionOf(stored(), CHOICE);

      const after = questionOf(
        changeQuestionType(CHOICE, 'RATING')(stored()),
        CHOICE,
      );

      expect(after).toEqual({
        key: before.key,
        id: before.id,
        title: before.title,
        text: before.text,
        selfText: before.selfText,
        category: before.category,
        isRequired: before.isRequired,
        type: 'RATING',
        scale: { min: 1, max: 5, step: 1, minLabel: null, maxLabel: null },
        ratingDisplay: 'STARS',
      });
    });

    it('to multiple choice: two options awaiting their text, new to the server, and one choice allowed', () => {
      const after = questionOf(changeQuestionType(Q1, 'MCQ')(stored()), Q1);

      expect(after).toMatchObject({
        type: 'MCQ',
        id: Q1,
        allowsMultiple: false,
        title: 'Question 101',
      });
      expect('scale' in after).toBe(false);
      expect(
        after.type === 'MCQ' &&
          after.options.map(({ text, id }) => ({ text, id })),
      ).toEqual([
        { text: '', id: undefined },
        { text: '', id: undefined },
      ]);
      expect(
        after.type === 'MCQ' &&
          new Set(after.options.map((option) => option.key)).size,
      ).toBe(2);
    });

    it('to text: no setting beyond those every question has', () => {
      const after = questionOf(changeQuestionType(Q1, 'TEXT')(stored()), Q1);

      expect(Object.keys(after).sort()).toEqual([
        'category',
        'id',
        'isRequired',
        'key',
        'selfText',
        'text',
        'title',
        'type',
      ]);
    });

    it('changes nothing when the type is the one the question has', () => {
      expect(
        questionOf(changeQuestionType(CHOICE, 'MCQ')(stored()), CHOICE),
      ).toEqual(questionOf(stored(), CHOICE));
    });
  });

  describe('options', () => {
    it('adds an option at the end, awaiting its text, and lets several be chosen', () => {
      const after = setAllowsMultiple(
        CHOICE,
        true,
      )(addOption(CHOICE, 'new-o')(stored()));

      expect(optionsOf(after, CHOICE).at(-1)).toEqual({
        key: 'new-o',
        text: '',
      });
      expect(questionOf(after, CHOICE)).toMatchObject({ allowsMultiple: true });
    });

    it('removes A, rewords B and moves C to first place; B and C keep their identifiers', () => {
      const after = [
        removeOption(O1),
        changeOption(O2, 'Most of the time'),
        moveOption(O3, -1),
      ].reduce((draft, edit) => edit(draft), stored());

      expect(optionsOf(after, CHOICE)).toEqual([
        { key: O3, id: O3, text: 'Always' },
        { key: O2, id: O2, text: 'Most of the time' },
      ]);
    });
  });
});
