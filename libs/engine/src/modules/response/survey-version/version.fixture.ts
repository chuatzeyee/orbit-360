import type {
  OptionId,
  QuestionId,
  SectionId,
  SurveyDefinition,
} from '@orbit360/contract';

/**
 * TEST DATA ONLY: a survey version with a question of each type and each
 * rating display, a scale with a step of 2, a single and a several-choice
 * question, required and optional questions, in two sections. It is the version of the scenarios. The web
 * client's specs hold a fixture of the same content.
 */

const id = <T extends string>(group: string, number: number): T =>
  `${group}0000000-0000-4000-8000-00000000000${number}` as T;

export const SECTIONS = {
  leading: id<SectionId>('a', 1),
  working: id<SectionId>('a', 2),
} as const;

export const QUESTIONS = {
  /** Required rating, 1 to 5, as stars. */
  stars: id<QuestionId>('b', 1),
  /** Optional rating, 0 to 10 in steps of 2, as numbered buttons. */
  numeric: id<QuestionId>('b', 2),
  /** Optional rating, 1 to 10, as a slider. */
  slider: id<QuestionId>('b', 3),
  /** Optional single choice of A, B and C. */
  single: id<QuestionId>('b', 4),
  /** Optional choice of several of D, E and F. */
  several: id<QuestionId>('b', 5),
  /** Required comment. */
  comment: id<QuestionId>('b', 6),
  /** Optional comment. */
  closing: id<QuestionId>('b', 7),
} as const;

export const OPTIONS = {
  a: id<OptionId>('c', 1),
  b: id<OptionId>('c', 2),
  c: id<OptionId>('c', 3),
  d: id<OptionId>('c', 4),
  e: id<OptionId>('c', 5),
  f: id<OptionId>('c', 6),
} as const;

/** A well-formed identifier that names nothing in the version. */
export const NOT_IN_VERSION = 'd0000000-0000-4000-8000-000000000001';

export const VERSION_FIXTURE: SurveyDefinition = {
  title: 'Team 360',
  description: 'How this colleague leads and works with others.',
  displayMode: 'ALL_AT_ONCE',
  sections: [
    {
      id: SECTIONS.leading,
      name: 'Leading people',
      description: 'Think of the last six months.',
      questions: [
        {
          id: QUESTIONS.stars,
          type: 'RATING',
          title: 'Sets direction',
          text: 'This person sets a clear direction.',
          selfText: 'I set a clear direction.',
          category: 'Teamwork',
          isRequired: true,
          scale: {
            min: 1,
            max: 5,
            step: 1,
            minLabel: 'Rarely',
            maxLabel: 'Always',
          },
          ratingDisplay: 'STARS',
        },
        {
          id: QUESTIONS.numeric,
          type: 'RATING',
          title: 'Gives feedback',
          text: 'This person gives feedback that helps.',
          selfText: null,
          category: 'Teamwork',
          isRequired: false,
          scale: { min: 0, max: 10, step: 2, minLabel: null, maxLabel: null },
          ratingDisplay: 'NUMERIC',
        },
        {
          id: QUESTIONS.slider,
          type: 'RATING',
          title: 'Develops others',
          text: 'This person helps others to grow.',
          selfText: null,
          category: 'Teamwork',
          isRequired: false,
          scale: { min: 1, max: 10, step: 1, minLabel: null, maxLabel: null },
          ratingDisplay: 'SLIDER',
        },
      ],
    },
    {
      id: SECTIONS.working,
      name: 'Working with others',
      description: null,
      questions: [
        {
          id: QUESTIONS.single,
          type: 'MCQ',
          title: 'Best described as',
          text: 'Which describes this person best?',
          selfText: null,
          category: 'Collaboration',
          isRequired: false,
          allowsMultiple: false,
          options: [
            { id: OPTIONS.a, text: 'A planner' },
            { id: OPTIONS.b, text: 'A doer' },
            { id: OPTIONS.c, text: 'A connector' },
          ],
        },
        {
          id: QUESTIONS.several,
          type: 'MCQ',
          title: 'Strengths',
          text: 'Which of these are strengths of this person?',
          selfText: null,
          category: 'Collaboration',
          isRequired: false,
          allowsMultiple: true,
          options: [
            { id: OPTIONS.d, text: 'Listening' },
            { id: OPTIONS.e, text: 'Explaining' },
            { id: OPTIONS.f, text: 'Deciding' },
          ],
        },
        {
          id: QUESTIONS.comment,
          type: 'TEXT',
          title: 'Keep doing',
          text: 'What should this person keep doing?',
          selfText: 'What should I keep doing?',
          category: 'Comments',
          isRequired: true,
        },
        {
          id: QUESTIONS.closing,
          type: 'TEXT',
          title: 'Anything else',
          text: 'Is there anything else you would like to say?',
          selfText: null,
          category: 'Comments',
          isRequired: false,
        },
      ],
    },
  ],
};
