import type {
  AssignmentId,
  AssignmentStatus,
  CycleId,
  CycleStatus,
  RaterGroupType,
} from '@orbit360/contract';
import { sampleAnswers, type SampleAnswer } from './answers';
import { sampleId } from './ids';
import { SAMPLE_PEOPLE, type SamplePersonKey } from './organisation';

/**
 * The three sample cycles: one closed with its results released, one active
 * with work still to do, and one draft. Dates are counted in days from the
 * day the demonstration is first opened, so the active cycle is always under
 * way and the closed one always in the recent past.
 */

/** The least number of responses an anonymous group needs in every sample cycle. */
export const SAMPLE_MINIMUM = 3;

export interface SampleAssignment {
  readonly id: AssignmentId;
  readonly rater: SamplePersonKey;
  readonly ratee: SamplePersonKey;
  readonly group: RaterGroupType;
  readonly status: AssignmentStatus;
  readonly answers: readonly SampleAnswer[];
  /** Days from the cycle's start to the submission; `null` unless submitted. */
  readonly submittedOnDay: number | null;
}

export interface SampleCycle {
  readonly id: CycleId;
  readonly name: string;
  readonly description: string;
  readonly status: CycleStatus;
  /** Days from the first visit: negative in the past. */
  readonly startsInDays: number;
  readonly endsInDays: number;
  /** For a closed cycle, the day it was closed and the day its results were released; otherwise `null`. */
  readonly closedInDays: number | null;
  readonly releasedInDays: number | null;
  readonly ratees: readonly SamplePersonKey[];
  readonly assignments: readonly SampleAssignment[];
}

/** Where each person tends to sit on the scale of 1 to 5 in the sample answers. */
const LEVELS: Readonly<Record<SamplePersonKey, number>> = {
  morgan: 3.8,
  priya: 4.1,
  helena: 4.2,
  tomasz: 3.9,
  ines: 4.3,
  kofi: 4.4,
  mei: 3.6,
  rafael: 3.7,
  sana: 4.0,
  jonas: 3.5,
  aroha: 4.1,
  dmitri: 3.4,
  bao: 3.9,
  leila: 3.8,
};

/** How many questions an assignment that is in progress has answered. */
const PART_DONE = 9;

type Plan = readonly [
  rater: SamplePersonKey,
  ratee: SamplePersonKey,
  group: RaterGroupType,
  status?: AssignmentStatus,
];

function assignmentsOf(
  cycle: number,
  plans: readonly Plan[],
): SampleAssignment[] {
  return plans.map(([rater, ratee, group, status = 'SUBMITTED'], position) => ({
    id: sampleId<AssignmentId>('assignment', cycle * 1000 + position + 1),
    rater,
    ratee,
    group,
    status,
    answers:
      status === 'PENDING'
        ? []
        : sampleAnswers({
            seed: `${cycle} ${rater} ${ratee}`,
            group,
            turn: {
              about: `${cycle} ${ratee}`,
              place: plans
                .slice(0, position)
                .filter((earlier) => earlier[1] === ratee).length,
            },
            level: LEVELS[ratee],
            upTo: status === 'IN_PROGRESS' ? PART_DONE : undefined,
          }),
    submittedOnDay: status === 'SUBMITTED' ? 3 + (position % 20) : null,
  }));
}

/** The assignments about one person: themselves, their recorded manager, and the peers and direct reports named. */
function about(
  ratee: SamplePersonKey,
  peers: readonly (SamplePersonKey | Plan)[],
  directReports: readonly (SamplePersonKey | Plan)[] = [],
  own: { self?: AssignmentStatus; manager?: AssignmentStatus } = {},
): Plan[] {
  const manager = SAMPLE_PEOPLE[ratee].manager;
  const plan = (from: SamplePersonKey | Plan, group: RaterGroupType): Plan =>
    typeof from === 'string' ? [from, ratee, group] : from;
  return [
    [ratee, ratee, 'SELF', own.self],
    ...(manager ? [[manager, ratee, 'MANAGER', own.manager] as Plan] : []),
    ...peers.map((peer) => plan(peer, 'PEER')),
    ...directReports.map((report) => plan(report, 'DIRECT_REPORT')),
  ];
}

/**
 * The closed cycle. Tomasz and Ines have every group shown; Kofi has peers
 * shown and nobody reporting to him; one of Mei's three peers never
 * submitted, and Jonas was given only two, so both have their peers withheld.
 */
const SPRING: SampleCycle = {
  id: sampleId<CycleId>('cycle', 1),
  name: 'Spring feedback round',
  description:
    'The first round with the Working together questionnaire. Closed, and its reports are released.',
  status: 'CLOSED',
  startsInDays: -75,
  endsInDays: -47,
  closedInDays: -45,
  releasedInDays: -40,
  ratees: ['tomasz', 'ines', 'kofi', 'mei', 'jonas'],
  assignments: assignmentsOf(1, [
    ...about(
      'tomasz',
      ['ines', 'priya', 'morgan'],
      ['kofi', 'mei', 'rafael', 'sana'],
    ),
    ...about('ines', ['tomasz', 'priya', 'bao'], ['jonas', 'aroha', 'dmitri']),
    ...about('kofi', ['mei', 'rafael', 'sana']),
    ...about('mei', ['kofi', 'rafael', ['sana', 'mei', 'PEER', 'IN_PROGRESS']]),
    ...about('jonas', ['aroha', 'dmitri']),
  ]),
};

/** The active cycle: under way, with assignments in all three states for several people. */
const AUTUMN: SampleCycle = {
  id: sampleId<CycleId>('cycle', 2),
  name: 'Autumn feedback round',
  description: 'The round now open. Feedback is due by the end date.',
  status: 'ACTIVE',
  startsInDays: -10,
  endsInDays: 18,
  closedInDays: null,
  releasedInDays: null,
  ratees: ['helena', 'rafael', 'sana', 'aroha', 'dmitri', 'priya'],
  assignments: assignmentsOf(2, [
    ...about(
      'helena',
      [
        ['morgan', 'helena', 'PEER', 'PENDING'],
        'priya',
        ['leila', 'helena', 'PEER', 'PENDING'],
      ],
      [
        ['tomasz', 'helena', 'DIRECT_REPORT', 'IN_PROGRESS'],
        ['ines', 'helena', 'DIRECT_REPORT', 'PENDING'],
      ],
      { self: 'IN_PROGRESS' },
    ),
    ...about(
      'rafael',
      [
        'kofi',
        ['mei', 'rafael', 'PEER', 'PENDING'],
        ['sana', 'rafael', 'PEER', 'IN_PROGRESS'],
      ],
      [],
      { self: 'PENDING', manager: 'PENDING' },
    ),
    ...about(
      'sana',
      [
        ['kofi', 'sana', 'PEER', 'PENDING'],
        ['mei', 'sana', 'PEER', 'PENDING'],
        'rafael',
      ],
      [],
      { manager: 'PENDING' },
    ),
    ...about(
      'aroha',
      [
        ['jonas', 'aroha', 'PEER', 'PENDING'],
        'dmitri',
        ['kofi', 'aroha', 'PEER', 'PENDING'],
      ],
      [],
      { self: 'PENDING' },
    ),
    ...about(
      'dmitri',
      [
        ['jonas', 'dmitri', 'PEER', 'IN_PROGRESS'],
        ['aroha', 'dmitri', 'PEER', 'PENDING'],
      ],
      [],
      { manager: 'PENDING' },
    ),
    ...about(
      'priya',
      [
        ['helena', 'priya', 'PEER', 'PENDING'],
        'leila',
        ['tomasz', 'priya', 'PEER', 'PENDING'],
      ],
      [['bao', 'priya', 'DIRECT_REPORT', 'PENDING']],
      { self: 'IN_PROGRESS' },
    ),
  ]),
};

/** The draft: two people on its list, nobody yet asked about them. */
const NEW_JOINERS: SampleCycle = {
  id: sampleId<CycleId>('cycle', 3),
  name: 'New joiners check-in',
  description: 'A draft, still being set up.',
  status: 'DRAFT',
  startsInDays: 30,
  endsInDays: 58,
  closedInDays: null,
  releasedInDays: null,
  ratees: ['bao', 'leila'],
  assignments: [],
};

export const SAMPLE_CYCLES = {
  closed: SPRING,
  active: AUTUMN,
  draft: NEW_JOINERS,
} as const;
