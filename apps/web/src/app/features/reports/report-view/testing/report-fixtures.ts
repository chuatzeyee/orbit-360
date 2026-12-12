// Reports as the server sends them, typed by the contract, for the specs of this
// feature and for its captures. The people and the two cycles
// are invented; every answer and comment is invented.
import type {
  AnonymousGroupType,
  IdentifiedGroupType,
  PersonRef,
  RateeReportDetail,
  RatingScale,
  ReportGroup,
  ReportRatee,
  UserId,
  WithheldMarker,
} from '@orbit360/contract';
import {
  ONE_TO_FIVE,
  type RatingAsked,
  type TextAsked,
  reportOf,
} from './report-builder';

const person = (id: string, displayName: string): PersonRef => ({
  id: id as UserId,
  displayName,
});

const ratee = (
  { id, displayName }: PersonRef,
  jobTitle: string | null,
  unit: string | null,
): ReportRatee => ({
  id,
  displayName,
  jobTitle,
  unit,
  unitLevel: unit === null ? null : 'Division',
});

export const AISHA = person('u-aisha', 'Aisha Redfern');
export const FARAH = person('u-farah', 'Farah Irwin');
export const BEN = person('u-ben', 'Ben Thorne');
export const GITA = person('u-gita', 'Gita Penhale');
export const WYNN_LOWE = person('u-wynnlowe', 'Tansy Wynn Lowe');
export const BEA_LINDEN = person('u-beelian', 'Dr Oda Bea Linden');

const shown = (
  raterGroupType: IdentifiedGroupType,
  rater: PersonRef,
): ReportGroup => ({
  raterGroupType,
  outcome: 'SHOWN',
  responseCount: 1,
  rater,
});

const noResponse = (raterGroupType: IdentifiedGroupType): ReportGroup => ({
  raterGroupType,
  outcome: 'NO_RESPONSE',
});

const group = (
  raterGroupType: AnonymousGroupType,
  responseCount: number,
  minimum = 3,
): ReportGroup => ({
  raterGroupType,
  outcome: 'SHOWN',
  responseCount,
  minimum,
});

const notShown = (
  raterGroupType: AnonymousGroupType,
  minimum = 3,
): ReportGroup => ({
  raterGroupType,
  outcome: 'WITHHELD',
  reason: 'TOO_FEW_RESPONSES',
  minimum,
});

// A marker has no place for a count, a figure or a comment: if this line
// ever compiles, the contract has given a withheld result a field it must not have.
export const A_MARKER: WithheldMarker = {
  raterGroupType: 'PEER',
  outcome: 'WITHHELD',
  reason: 'TOO_FEW_RESPONSES',
  minimum: 3,
  // @ts-expect-error A withheld result carries no count.
  answerCount: 2,
};

const COMMUNICATES: Omit<RatingAsked, 'ratings'> = {
  type: 'RATING',
  title: 'Communicates clearly',
  text: 'This person communicates clearly.',
  category: 'Communication',
};

const DO_MORE_OF: Omit<TextAsked, 'comments'> = {
  type: 'TEXT',
  title: 'What to do more of',
  text: 'What should this person do more of?',
  category: 'Communication',
};

/** Aisha in cycle A: two peers responded, so peers are not shown; two of four direct reports commented. */
export const AISHA_REPORT: RateeReportDetail = reportOf({
  ratee: ratee(AISHA, 'Engineering Manager', 'Human Resources (HRD)'),
  recordedManager: FARAH,
  groups: [
    shown('SELF', AISHA),
    shown('MANAGER', FARAH),
    notShown('PEER'),
    group('DIRECT_REPORT', 4),
  ],
  questions: [
    {
      ...COMMUNICATES,
      ratings: { SELF: [4], MANAGER: [3], DIRECT_REPORT: [4, 5, 3, 4] },
    },
    {
      ...DO_MORE_OF,
      comments: {
        SELF: ['Make more time to coach the newer engineers.'],
        MANAGER: [
          'Share the reasoning behind a decision as well as the decision.',
        ],
        DIRECT_REPORT: [
          'Tell us sooner when priorities change.',
          'More time in the design reviews.',
        ],
      },
    },
  ],
});

/** Cycle A with a third direct report commenting, so that their comments are shown. */
export const AISHA_WITH_THREE_COMMENTS: RateeReportDetail = reportOf({
  ratee: AISHA_REPORT.ratee,
  recordedManager: FARAH,
  groups: AISHA_REPORT.groups,
  questions: [
    {
      ...COMMUNICATES,
      ratings: { SELF: [4], MANAGER: [3], DIRECT_REPORT: [4, 5, 3, 4] },
    },
    {
      ...DO_MORE_OF,
      comments: {
        SELF: ['Make more time to coach the newer engineers.'],
        MANAGER: [
          'Share the reasoning behind a decision as well as the decision.',
        ],
        DIRECT_REPORT: [
          'Tell us sooner when priorities change.',
          'More time in the design reviews.',
          'Keep the weekly notes going.\nThey save everyone a meeting.',
        ],
      },
    },
  ],
});

/** Ben in cycle B: three peers, one of whom left the second question blank; two direct reports. */
export const BEN_REPORT: RateeReportDetail = reportOf({
  cycleName: 'Year-end 360 review 2026',
  ratee: ratee(BEN, 'Senior Engineer', 'DELIVERY'),
  recordedManager: AISHA,
  resultsReleased: true,
  groups: [
    shown('SELF', BEN),
    shown('MANAGER', AISHA),
    group('PEER', 3),
    notShown('DIRECT_REPORT'),
  ],
  questions: [
    {
      type: 'RATING',
      title: 'Gives useful feedback',
      text: 'This person gives feedback that others can use.',
      category: 'Developing people',
      ratings: { SELF: [4], MANAGER: [4], PEER: [4, 3, 5] },
    },
    {
      type: 'RATING',
      title: 'Develops others',
      text: 'This person helps others to develop.',
      category: 'Developing people',
      ratings: { SELF: [4], MANAGER: [3], PEER: [4, 2] },
    },
  ],
});

/** Gita in cycle A: herself and her manager; nobody was assigned as a peer or a direct report. */
export const GITA_REPORT: RateeReportDetail = reportOf({
  ratee: ratee(GITA, 'Engineer', 'DELIVERY'),
  recordedManager: BEN,
  groups: [
    shown('SELF', GITA),
    shown('MANAGER', BEN),
    notShown('PEER'),
    notShown('DIRECT_REPORT'),
  ],
  questions: [
    { ...COMMUNICATES, ratings: { SELF: [4], MANAGER: [5] } },
    { ...DO_MORE_OF, comments: {} },
  ],
});

/** A ratee about whom nothing can be shown: the same whether nobody responded or one or two peers did. */
export const NOTHING_TO_SHOW_REPORT: RateeReportDetail = reportOf({
  ratee: ratee(person('u-harlan', 'Harlan Zeller'), null, null),
  recordedManager: null,
  groups: [
    noResponse('SELF'),
    noResponse('MANAGER'),
    notShown('PEER'),
    notShown('DIRECT_REPORT'),
  ],
  questions: [
    { ...COMMUNICATES, ratings: {} },
    { ...DO_MORE_OF, comments: {} },
  ],
});

/** Only the self-assessment can be shown: no manager's response, and one peer's. */
export const SELF_ONLY_REPORT: RateeReportDetail = reportOf({
  ratee: ratee(person('u-chet', 'Chet Wilder'), 'Engineer', 'DELIVERY'),
  recordedManager: AISHA,
  groups: [
    shown('SELF', person('u-chet', 'Chet Wilder')),
    noResponse('MANAGER'),
    notShown('PEER'),
    notShown('DIRECT_REPORT'),
  ],
  questions: [
    { ...COMMUNICATES, ratings: { SELF: [4] } },
    {
      ...DO_MORE_OF,
      comments: { SELF: ['Ask for help earlier.'] },
    },
  ],
});

/** A cycle that uses the self and manager groups only. */
export const TWO_GROUPS_REPORT: RateeReportDetail = reportOf({
  ratee: ratee(GITA, 'Engineer', 'DELIVERY'),
  recordedManager: BEN,
  groups: [shown('SELF', GITA), shown('MANAGER', BEN)],
  questions: [
    { ...COMMUNICATES, ratings: { SELF: [4], MANAGER: [5] } },
    {
      ...DO_MORE_OF,
      comments: { MANAGER: ['Speak up more in planning.'] },
    },
  ],
});

const ONE_TO_TEN: RatingScale = {
  min: 1,
  max: 10,
  step: 1,
  minLabel: 'Not at all likely',
  maxLabel: 'Certain',
};

// Eleven statements in five categories, each with the self-rating, the manager's rating
// and six peers' ratings. Two direct reports responded, so that group is not shown.
const RATED: readonly (readonly [
  string,
  string,
  number,
  number,
  readonly number[],
])[] = [
  [
    'Technical judgement',
    'Makes sound technical decisions',
    4,
    5,
    [5, 4, 5, 4, 5, 4],
  ],
  [
    'Technical judgement',
    'Weighs risk before committing',
    4,
    5,
    [4, 5, 5, 4, 4, 5],
  ],
  ['Delivering outcomes', 'Delivers what was agreed', 4, 5, [4, 5, 4, 4, 5, 4]],
  [
    'Delivering outcomes',
    'Keeps others informed of progress',
    4,
    4,
    [4, 4, 5, 4, 4, 5],
  ],
  ['Working with others', 'Works well across teams', 4, 4, [4, 4, 4, 5, 3, 4]],
  ['Working with others', 'Shares what they know', 3, 4, [4, 4, 5, 3, 4, 4]],
  [
    'Communicating clearly',
    'Explains technical choices clearly',
    4,
    4,
    [4, 3, 4, 4, 3, 4],
  ],
  [
    'Communicating clearly',
    'Listens before deciding',
    4,
    3,
    [4, 4, 3, 4, 4, 3],
  ],
  [
    'Communicating clearly',
    'Writes reports others can act on',
    4,
    4,
    [3, 4, 4, 4, 3, 4],
  ],
  ['Developing people', 'Gives useful feedback', 4, 3, [3, 4, 3, 3, 4, 3]],
  ['Developing people', 'Develops others', 3, 3, [3, 3, 4, 3, 2, 4]],
];

/**
 * A survey with two scales: eleven statements on 1 to 5, one question on
 * 1 to 10, a single-choice question and two comment questions, as the accepted design
 * of the report has them.
 */
export const TWO_SCALES_REPORT: RateeReportDetail = reportOf({
  ratee: ratee(WYNN_LOWE, 'Principal Engineer', 'DELIVERY'),
  recordedManager: BEA_LINDEN,
  resultsReleased: true,
  groups: [
    shown('SELF', WYNN_LOWE),
    shown('MANAGER', BEA_LINDEN),
    group('PEER', 6),
    notShown('DIRECT_REPORT'),
  ],
  questions: [
    ...RATED.map(
      ([category, title, self, manager, peers]): RatingAsked => ({
        type: 'RATING',
        title,
        text: `This person ${title.charAt(0).toLowerCase()}${title.slice(1)}.`,
        category,
        scale: ONE_TO_FIVE,
        ratings: { SELF: [self], MANAGER: [manager], PEER: peers },
      }),
    ),
    {
      type: 'RATING',
      title: 'Would choose to work with',
      text: 'How likely are you to choose to work with this person on a demanding project?',
      category: 'Working with others',
      scale: ONE_TO_TEN,
      ratings: { SELF: [8], MANAGER: [9], PEER: [8, 9, 8, 7, 9, 8] },
    },
    {
      type: 'MCQ',
      title: 'Where feedback would help most',
      text: 'Where would feedback help this person most over the next year?',
      category: 'Developing people',
      options: ['Technical depth', 'Leading others', 'Planning'],
      choices: {
        SELF: [[1]],
        MANAGER: [[1]],
        PEER: [[1], [1], [2], [1], [0], [2]],
      },
    },
    {
      type: 'TEXT',
      title: 'Keep doing',
      text: 'What should this person keep doing?',
      category: 'Working with others',
      comments: {
        MANAGER: [
          'The design reviews set the standard for the department. Keep running them exactly as they are run now.',
        ],
        PEER: [
          'Reads the whole document before the meeting, so the questions are about the design and not about which page we are on.',
          'When the antenna trial slipped, the test plan was rewritten over a weekend and shared without any fuss.',
          'Clear, direct written reports. I reuse the structure of the trial reports for my own.',
          'Always willing to look over a link budget, even for projects that belong to another team.',
        ],
      },
    },
    {
      type: 'TEXT',
      title: 'One change',
      text: 'What one change would make this person more effective?',
      category: 'Developing people',
      comments: {
        MANAGER: [
          'Delegate more of the signal-processing work. The two junior engineers on the team need those problems in order to grow.',
        ],
        PEER: [
          'Slowing down in the first ten minutes of a review would bring more people along.',
          'More notice before interface definitions change. The last change reached us through a failed build.',
          'Say what you think earlier in planning. The objections are usually right, and they usually arrive a week late.',
        ],
      },
    },
  ],
});
