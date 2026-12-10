import type { RateeReportDetail } from '@orbit360/contract';
import { STANDARD_BOUND_TEMPLATE } from '../../reporting/report/bound-template';
import {
  choiceQuestion,
  chose,
  definitionOf,
  exampleCycle,
  fourGroups,
  rated,
  ratingQuestion,
  submitted,
  textQuestion,
  wrote,
  type ExampleAssignment,
  type ExampleCycle,
  type PersonName,
} from '../../reporting/report/examples/example-cycles';
import type { StoredAnswer } from '../../reporting/results/answers';
import { reportOfCycle } from '../../reporting/report/examples/example-report';

/**
 * Reports for the specs of the design: a cycle with three rating questions
 * in two categories, a question on a scale of its own, a choice question
 * and two text questions, in which a group can be put under its minimum
 * with whatever answers a spec gives it. The answers of a group under its
 * minimum are the only thing two such reports differ in, so a spec can ask
 * that nothing worked out from them differs.
 */

/** Words no report may ever hold: the comments of a group that is not shown. */
export const SENTINEL = 'SENTINEL-OF-A-GROUP-NOT-SHOWN';

const QUESTIONS = [
  ratingQuestion(1, {
    title: 'Communicates clearly',
    category: 'Communication',
  }),
  ratingQuestion(2, { title: 'Listens well', category: 'Communication' }),
  ratingQuestion(3, { title: 'Plans ahead', category: 'Planning' }),
  ratingQuestion(4, {
    title: 'Overall effectiveness',
    category: 'Overall',
    scale: { min: 1, max: 10, step: 1, minLabel: 'Low', maxLabel: 'High' },
  }),
  choiceQuestion(5, { title: 'Works best', category: 'Planning' }),
  textQuestion(6, { title: 'What should this person do more of?' }),
  textQuestion(7, { title: 'What should this person stop doing?' }),
];

/** What one rater of a hidden group answered: three ratings, the wide scale, a choice and two comments. */
export interface HiddenAnswers {
  readonly ratings: readonly [number, number, number];
  readonly wide: number;
  readonly choice: number;
  readonly comment: string;
}

const answersOf = (given: HiddenAnswers) => [
  rated(1, given.ratings[0]),
  rated(2, given.ratings[1]),
  rated(3, given.ratings[2]),
  rated(4, given.wide),
  chose(5, given.choice),
  wrote(6, `${given.comment} more`),
  wrote(7, `${given.comment} stop`),
];

const plain = (a: number, b: number, c: number, wide: number, say: string) =>
  answersOf({ ratings: [a, b, c], wide, choice: 1, comment: say });

const PEERS: readonly PersonName[] = ['imran', 'jodie', 'kumar'];
const REPORTS: readonly PersonName[] = ['ben', 'chet', 'devi', 'ethan'];

export type HiddenGroup = 'PEER' | 'DIRECT_REPORT' | 'NONE';

/**
 * The cycle, with the group named under its minimum of three: its raters
 * are as many as `hidden` lists (one or two), answering as it says.
 */
export function cycleWith(
  group: HiddenGroup,
  hidden: readonly HiddenAnswers[],
): ExampleCycle {
  const shown = (
    raters: readonly PersonName[],
    of: 'PEER' | 'DIRECT_REPORT',
  ): ExampleAssignment[] =>
    group === of
      ? Array.from(hidden, (answers, at) =>
          submitted(raters[at], 'aisha', of, ...answersOf(answers)),
        )
      : raters.map((rater, at) =>
          submitted(
            rater,
            'aisha',
            of,
            ...plain(
              2 + (at % 3),
              3 + (at % 2),
              4 - (at % 2),
              6 + at,
              `Said ${rater}`,
            ),
          ),
        );
  return exampleCycle({
    name: 'A cycle for designs',
    definition: definitionOf(QUESTIONS),
    groups: fourGroups(3),
    ratees: ['aisha'],
    assignments: [
      submitted('aisha', 'aisha', 'SELF', ...plain(4, 5, 2, 8, 'Said self')),
      submitted(
        'farah',
        'aisha',
        'MANAGER',
        ...plain(3, 4, 4, 7, 'Said manager'),
      ),
      ...shown(PEERS, 'PEER'),
      ...shown(REPORTS, 'DIRECT_REPORT'),
    ],
  });
}

/**
 * The cycle with every group at its three or more, the peers answering as
 * given: a spec leaves an answer out, or gives other values, to put one
 * question's cell under its minimum inside a group that is shown, or to
 * vary a group a design's own minimum withholds.
 */
export function cycleOfPeers(
  peers: readonly (readonly StoredAnswer[])[],
): ExampleCycle {
  const cycle = cycleWith('NONE', []);
  return {
    ...cycle,
    assignments: [
      ...cycle.assignments.filter(({ group }) => group !== 'PEER'),
      ...peers.map((answers, at) =>
        submitted(PEERS[at], 'aisha', 'PEER', ...answers),
      ),
    ],
  };
}

/** One peer's answers: three ratings, the wide scale, a choice and two comments; `null` leaves the answer out. */
export const peerAnswers = (
  first: number | null,
  rest: number,
  say: string | null,
): readonly StoredAnswer[] => [
  ...(first === null ? [] : [rated(1, first)]),
  rated(2, rest),
  rated(3, rest),
  rated(4, rest),
  chose(5, 1),
  ...(say === null ? [] : [wrote(6, say)]),
  wrote(7, 'Said by every peer'),
];

/** Two sets of answers of a hidden group that share nothing: other ratings, other choices, another number of raters. */
export const HIDDEN_ONE: readonly HiddenAnswers[] = [
  { ratings: [1, 1, 1], wide: 1, choice: 2, comment: `${SENTINEL} one` },
  { ratings: [1, 2, 1], wide: 2, choice: 2, comment: `${SENTINEL} two` },
];
export const HIDDEN_OTHER: readonly HiddenAnswers[] = [
  { ratings: [5, 5, 5], wide: 10, choice: 3, comment: `${SENTINEL} three` },
];

/** The report of the cycle's one ratee, built with the standard template unless another is given. */
export function reportWith(
  group: HiddenGroup,
  hidden: readonly HiddenAnswers[] = HIDDEN_ONE,
  template = STANDARD_BOUND_TEMPLATE,
): RateeReportDetail {
  return reportOfCycle(cycleWith(group, hidden), 'aisha', template);
}

/** A report in which nobody but the ratee answered: nothing may be shown. */
export function reportOfSelfOnly(): RateeReportDetail {
  const cycle = cycleWith('NONE', []);
  return reportOfCycle(
    {
      ...cycle,
      assignments: cycle.assignments.filter(({ group }) => group === 'SELF'),
    },
    'aisha',
    STANDARD_BOUND_TEMPLATE,
  );
}
