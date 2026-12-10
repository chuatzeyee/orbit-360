import type {
  MultipleChoiceQuestion,
  OptionId,
  QuestionId,
  RatingQuestion,
  SectionId,
  SurveyDefinition,
  TextQuestion,
} from '@orbit360/contract';

// A survey version for this feature's specs, typed by the contract and holding what
// the API's fixture holds: a question of each type and each
// rating display, a scale with a step of 2, a single and a several-choice question,
// required and optional questions, in two sections. Test sources only.

function id<T extends string>(kind: string, n: number): T {
  return `${kind}0000000-0000-4000-8000-${String(n).padStart(12, '0')}` as T;
}

export const OPTION = {
  A: id<OptionId>('a', 1),
  B: id<OptionId>('a', 2),
  C: id<OptionId>('a', 3),
  D: id<OptionId>('a', 4),
  E: id<OptionId>('a', 5),
  F: id<OptionId>('a', 6),
} as const;

/** Required. Stars, 1 to 5, with end labels and self-assessment wording. */
export const STARS: RatingQuestion = {
  id: id<QuestionId>('b', 1),
  title: 'Listening',
  text: 'Listens to other views before settling on an approach.',
  selfText: 'I listen to other views before settling on an approach.',
  category: 'Working with others',
  isRequired: true,
  type: 'RATING',
  scale: { min: 1, max: 5, step: 1, minLabel: 'Never', maxLabel: 'Always' },
  ratingDisplay: 'STARS',
};

/** Required. Numbered buttons, 1 to 10, with end labels and no self-assessment wording. */
export const NUMERIC: RatingQuestion = {
  id: id<QuestionId>('b', 2),
  title: 'Demanding project',
  text: 'How likely are you to choose to work with this person on a demanding project?',
  selfText: null,
  category: 'Working with others',
  isRequired: true,
  type: 'RATING',
  scale: {
    min: 1,
    max: 10,
    step: 1,
    minLabel: 'Not at all likely',
    maxLabel: 'Certain',
  },
  ratingDisplay: 'NUMERIC',
};

/** Optional. A slider, 1 to 10, with no end labels. */
export const SLIDER: RatingQuestion = {
  id: id<QuestionId>('b', 3),
  title: 'Sharing',
  text: 'Shares what others need to know without being asked.',
  selfText: null,
  category: 'Working with others',
  isRequired: false,
  type: 'RATING',
  scale: { min: 1, max: 10, step: 1, minLabel: null, maxLabel: null },
  ratingDisplay: 'SLIDER',
};

/** Optional. One of A, B and C. */
export const SINGLE: MultipleChoiceQuestion = {
  id: id<QuestionId>('b', 4),
  title: 'Working pattern',
  text: 'How have you mostly worked with this person?',
  selfText: null,
  category: 'Working with others',
  isRequired: false,
  type: 'MCQ',
  allowsMultiple: false,
  options: [
    { id: OPTION.A, text: 'On the same project' },
    { id: OPTION.B, text: 'Across teams' },
    { id: OPTION.C, text: 'Only in meetings' },
  ],
};

/** Optional. Any of D, E and F. */
export const SEVERAL: MultipleChoiceQuestion = {
  id: id<QuestionId>('b', 5),
  title: 'Strengths',
  text: 'Which of these does this person do well?',
  selfText: null,
  category: 'In your words',
  isRequired: false,
  type: 'MCQ',
  allowsMultiple: true,
  options: [
    { id: OPTION.D, text: 'Explains clearly' },
    { id: OPTION.E, text: 'Plans ahead' },
    { id: OPTION.F, text: 'Supports others' },
  ],
};

/** Required. A comment. */
export const TEXT: TextQuestion = {
  id: id<QuestionId>('b', 6),
  title: 'One thing',
  text: 'What is one thing this person does that makes the team’s work better?',
  selfText: null,
  category: 'In your words',
  isRequired: true,
  type: 'TEXT',
};

/** Optional. Numbered buttons on 0 to 10 in steps of 2. */
export const STEPPED: RatingQuestion = {
  id: id<QuestionId>('b', 7),
  title: 'Recommend',
  text: 'How strongly would you recommend this person as a mentor?',
  selfText: null,
  category: 'In your words',
  isRequired: false,
  type: 'RATING',
  scale: { min: 0, max: 10, step: 2, minLabel: null, maxLabel: null },
  ratingDisplay: 'NUMERIC',
};

export const SECTION_ONE = id<SectionId>('c', 1);
export const SECTION_TWO = id<SectionId>('c', 2);

/** Two sections, shown one at a time; three required questions, two in the first. */
export const VERSION: SurveyDefinition = {
  title: 'Team 360',
  description: 'The year-end questions.',
  displayMode: 'SEQUENTIAL',
  sections: [
    {
      id: SECTION_ONE,
      name: 'Working with others',
      description:
        'How each person works with the people around them. Think about the last six months, not the last week.',
      questions: [STARS, NUMERIC, SLIDER, SINGLE],
    },
    {
      id: SECTION_TWO,
      name: 'In your words',
      description: null,
      questions: [SEVERAL, TEXT, STEPPED],
    },
  ],
};

/** The same version, shown all on one page. */
export const VERSION_ON_ONE_PAGE: SurveyDefinition = {
  ...VERSION,
  displayMode: 'ALL_AT_ONCE',
};

/** A question identifier that is in no version. */
export const NOT_IN_VERSION = id<QuestionId>('b', 99);
