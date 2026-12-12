// Test support. The reports the specs of Neue draw from, built on the report builder
// the web report's own specs use: the shape of the seeded questionnaire with every
// group shown, with peers not shown, with no comments, with a long name, and one about
// whom nothing can be shown. Every person and every word is invented. Nothing in the
// application imports it.
import type {
  PersonRef,
  RateeReportDetail,
  RaterGroupType,
  RatingScale,
  ReportGroup,
  UserId,
} from '@orbit360/contract';
import {
  type ChoiceAsked,
  type RatingAsked,
  type ReportAsked,
  type TextAsked,
  reportOf,
} from '../../report-view/testing/report-builder';

const person = (id: string, displayName: string): PersonRef => ({
  id: id as UserId,
  displayName,
});

const NELL = person('u-nell', 'Nell Ashby');
const OWEN = person('u-owen', 'Owen Marlow');
const LONG = person('u-long', 'Dr Anneliese Featherstonehaugh Okonkwo');

export const OUT_OF_TEN: RatingScale = {
  min: 0,
  max: 10,
  step: 1,
  minLabel: 'Not at all',
  maxLabel: 'Completely',
};

type Given = Partial<Record<RaterGroupType, readonly number[]>>;

/**
 * The ratings of one statement: each group's, moved by `lift` so that questions differ.
 * `drop` lowers what everyone but the person gave, so that one section stands below the
 * others and below the person's own view of it.
 */
const ratings = (lift: number, scale = 1, drop = 0): Given => ({
  SELF: [(4 - (lift % 2)) * scale],
  MANAGER: [(3 + (lift % 3 === 0 ? 1 : 0) - drop) * scale],
  PEER: [4, 3 + (lift % 2), 5, 4].map((value) => (value - drop) * scale),
  DIRECT_REPORT: [5, 4, 3 + (lift % 3)].map((value) => (value - drop) * scale),
});

const statement = (
  category: string,
  title: string,
  at: number,
  drop = 0,
): RatingAsked => ({
  type: 'RATING',
  title,
  text: `${title}, as others see it day to day.`,
  category,
  ratings: ratings(at, 1, drop),
});

const outOfTen = (title: string, at: number): RatingAsked => ({
  type: 'RATING',
  title,
  text: `${title}, out of ten.`,
  category: 'Overall',
  scale: OUT_OF_TEN,
  ratings: ratings(at, 2),
});

const comment = (category: string, at: number): TextAsked => ({
  type: 'TEXT',
  title: `Comments on ${category.toLowerCase()}`,
  text: `What would you say about ${category.toLowerCase()}?`,
  category,
  comments: {
    SELF: [`My own note on ${category.toLowerCase()}.`],
    MANAGER: [`The manager's note ${at}.`],
    PEER: [
      `A peer's first note ${at}.`,
      `A peer's second note ${at}.`,
      `A peer's third note ${at}.`,
    ],
    DIRECT_REPORT: [
      `A first note from the team ${at}.`,
      `A second note from the team ${at}.`,
      `A third note from the team ${at}.`,
    ],
  },
});

/** Fourteen statements on the main scale, two questions out of ten and five comment questions, in five categories. */
const QUESTIONS: ReportAsked['questions'] = [
  ...[
    'Explains things clearly',
    'Listens before responding',
    'Keeps people informed',
    'Writes usefully',
  ].map((title, at) => statement('Communication', title, at)),
  comment('Communication', 1),
  ...[
    'Is easy to work with',
    'Shares what they know',
    'Asks for other views',
    'Handles disagreement well',
  ].map((title, at) => statement('Working with others', title, at + 4)),
  comment('Working with others', 2),
  ...[
    'Does what they say they will',
    'Sets sensible priorities',
    'Pays attention to quality',
    'Copes with change',
  ].map((title, at) => statement('Getting things done', title, at + 8)),
  comment('Getting things done', 3),
  statement('Growth', 'Asks for feedback', 12, 1),
  statement('Growth', 'Helps others grow', 13, 1),
  outOfTen('Overall effectiveness', 0),
  outOfTen('Would work with again', 1),
  comment('Growth', 4),
  comment('Overall', 5),
];

const ALL_SHOWN: readonly ReportGroup[] = [
  { raterGroupType: 'SELF', outcome: 'SHOWN', responseCount: 1, rater: NELL },
  {
    raterGroupType: 'MANAGER',
    outcome: 'SHOWN',
    responseCount: 1,
    rater: OWEN,
  },
  { raterGroupType: 'PEER', outcome: 'SHOWN', responseCount: 4, minimum: 3 },
  {
    raterGroupType: 'DIRECT_REPORT',
    outcome: 'SHOWN',
    responseCount: 3,
    minimum: 3,
  },
];

const PEERS_WITHHELD: readonly ReportGroup[] = ALL_SHOWN.map((group) =>
  group.raterGroupType === 'PEER'
    ? {
        raterGroupType: 'PEER',
        outcome: 'WITHHELD',
        reason: 'TOO_FEW_RESPONSES',
        minimum: 3,
      }
    : group,
);

const NOBODY: readonly ReportGroup[] = [
  { raterGroupType: 'SELF', outcome: 'NO_RESPONSE' },
  { raterGroupType: 'MANAGER', outcome: 'NO_RESPONSE' },
  {
    raterGroupType: 'PEER',
    outcome: 'WITHHELD',
    reason: 'TOO_FEW_RESPONSES',
    minimum: 3,
  },
  {
    raterGroupType: 'DIRECT_REPORT',
    outcome: 'WITHHELD',
    reason: 'TOO_FEW_RESPONSES',
    minimum: 3,
  },
];

const base: Omit<ReportAsked, 'groups' | 'questions'> = {
  cycleName: 'Spring review',
  ratee: { ...NELL, jobTitle: 'Product Lead', unit: 'Delivery', unitLevel: 'Division' },
  recordedManager: OWEN,
  resultsReleased: true,
};

/** The questions with nothing given by anyone: what a report about whom nothing can be shown is built from. */
const unanswered = QUESTIONS.map((question) =>
  question.type === 'RATING'
    ? { ...question, ratings: {} }
    : question.type === 'TEXT'
      ? { ...question, comments: {} }
      : question,
);

/** The reviewee gave no answer about themselves; everyone else did. */
const NO_SELF: readonly ReportGroup[] = ALL_SHOWN.map((group) =>
  group.raterGroupType === 'SELF'
    ? { raterGroupType: 'SELF', outcome: 'NO_RESPONSE' }
    : group,
);

const withoutSelf = QUESTIONS.map((question) =>
  question.type === 'RATING'
    ? { ...question, ratings: { ...question.ratings, SELF: [] } }
    : question.type === 'TEXT'
      ? { ...question, comments: { ...question.comments, SELF: [] } }
      : question,
);

/** Eight sections of two statements each, and one comment question. */
const EIGHT: ReportAsked['questions'] = [
  ...[
    'Clarity',
    'Listening',
    'Reliability',
    'Judgement',
    'Openness',
    'Care for quality',
    'Support for others',
    'Learning',
  ].flatMap((category, at) => [
    statement(category, `${category} in everyday work`, at * 2),
    statement(category, `${category} when things are hard`, at * 2 + 1),
  ]),
  comment('Learning', 1),
];

const LONG_TEXT =
  'Takes the time to explain the reasons behind a decision to everyone it touches, including people outside the team, and checks afterwards that what was said was also what was understood, even when the week is short and the decision was not theirs alone';

/** A large team: fourteen peers and twenty-three direct reports answered. */
const MANY: readonly ReportGroup[] = ALL_SHOWN.map((group) =>
  group.raterGroupType === 'PEER'
    ? { ...group, responseCount: 14 }
    : group.raterGroupType === 'DIRECT_REPORT'
      ? { ...group, responseCount: 23 }
      : group,
) as readonly ReportGroup[];

const CHOICE: ChoiceAsked = {
  type: 'MCQ',
  title: 'Where they help most',
  text: 'Where does this person help the team most?',
  category: 'Communication',
  options: ['In meetings', 'In writing', 'One to one'],
  choices: {
    SELF: [[0]],
    MANAGER: [[2]],
    PEER: [[0], [0], [1], [2]],
    DIRECT_REPORT: [[2], [2], [0]],
  },
};

export const NEUE_REPORTS = {
  /** Every group shown: the seeded shape, fifteen pages. */
  full: reportOf({ ...base, groups: ALL_SHOWN, questions: QUESTIONS }),
  /** Peers not shown: fewer than the minimum responded. */
  peersWithheld: reportOf({
    ...base,
    groups: PEERS_WITHHELD,
    questions: QUESTIONS,
  }),
  /** The same questionnaire without its comment questions. */
  noComments: reportOf({
    ...base,
    groups: ALL_SHOWN,
    questions: QUESTIONS.filter((question) => question.type !== 'TEXT'),
  }),
  /** A name too long for one line of the cover. */
  longName: reportOf({
    ...base,
    ratee: {
      ...LONG,
      jobTitle: 'Head of Customer Support and Training',
      unit: null,
      unitLevel: null,
    },
    groups: ALL_SHOWN,
    questions: QUESTIONS,
  }),
  /** The reviewee did not answer about themselves. */
  noSelf: reportOf({ ...base, groups: NO_SELF, questions: withoutSelf }),
  /** A questionnaire of one section and no comment question. */
  oneSection: reportOf({
    ...base,
    groups: ALL_SHOWN,
    questions: QUESTIONS.filter(
      (question) =>
        question.category === 'Communication' && question.type !== 'TEXT',
    ),
  }),
  /** A questionnaire of eight sections. */
  eightSections: reportOf({ ...base, groups: ALL_SHOWN, questions: EIGHT }),
  /** A statement whose title and text run long, in a section of seven questions. */
  longTexts: reportOf({
    ...base,
    groups: PEERS_WITHHELD,
    questions: [
      {
        ...statement('Communication', LONG_TEXT, 0),
        text: `${LONG_TEXT}. ${LONG_TEXT}.`,
      },
      ...QUESTIONS.slice(0, 5),
      statement('Communication', 'Says when they do not know', 3),
      statement('Communication', 'Gives credit to others', 5),
    ],
  }),
  /** Large groups, and a question answered by choosing from a list. */
  manyAnswers: reportOf({
    ...base,
    groups: MANY,
    questions: [CHOICE, ...QUESTIONS],
  }),
  /** Nobody identified responded and neither anonymous group is shown. */
  nothingToShow: reportOf({ ...base, groups: NOBODY, questions: unanswered }),
} as const satisfies Record<string, RateeReportDetail>;

export type NeueFixtureState = keyof typeof NEUE_REPORTS;
