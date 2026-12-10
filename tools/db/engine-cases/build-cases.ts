// The shared named cases of the anonymity wall, written by RUNNING the engine.
//
// Each case is a small run as the tables would hold it (people, questions,
// reviewer groups, assignments with their stored answers, the minimums of the
// run and of its report template) and what the engine's own rule makes of it:
// the rows to store, and what a report shows in place of each cell. The
// database tests load every case, close the run and compare what SQL stored
// and what the one door returns with these expectations, cell for cell.
//
// Nothing of libs/ is changed. The engine's sources are imported as they are
// and bundled by tools/db/emit-cases.mjs. The people and every comment are
// invented (they are the engine's own example people).
import type { SurveyQuestion } from '../../../libs/contract/src/index';
import {
  computeRatee,
  type GroupInput,
  type RateeRows,
} from '../../../libs/engine/src/modules/reporting/results/compute-ratee';
import {
  MoreThanOneIdentifiedResponse,
  REASONS,
} from '../../../libs/engine/src/modules/reporting/results/failure-reasons';
import {
  checkSettings,
  type CheckedGroup,
  type GroupSetting,
} from '../../../libs/engine/src/modules/reporting/results/settings-check';
import {
  average,
  distributionOver,
  middleValue,
  mostCommonValue,
  type NonEmpty,
} from '../../../libs/engine/src/modules/reporting/results/statistics';
import { surveyShapeOf } from '../../../libs/engine/src/modules/reporting/results/survey-shape';
import {
  markerFor,
  raisedGroup,
} from '../../../libs/engine/src/modules/reporting/report/template/apply-cell-rules';
import {
  COMMENTS,
  DISPLAY_NAMES,
  MANAGERS,
  choiceQuestion,
  chose,
  cycleA,
  cycleAWithThreeDirectReportComments,
  cycleB,
  definitionOf,
  fourGroups,
  optionId,
  questionId,
  rated,
  ratingQuestion,
  textQuestion,
  twoScalesCycle,
  wrote,
  type ExampleCycle,
} from '../../../libs/engine/src/modules/reporting/report/examples/example-cycles';

type Group = 'SELF' | 'MANAGER' | 'PEER' | 'DIRECT_REPORT';

interface StoredAnswer {
  readonly questionId: string;
  readonly numericValue: number | null;
  readonly textValue: string | null;
  readonly selectedOptionIds: string | null;
}

interface Assignment {
  readonly rater: string;
  readonly ratee: string;
  readonly group: Group;
  readonly submitted: boolean;
  readonly answers: readonly StoredAnswer[];
}

interface Person {
  readonly displayName: string;
  readonly manager: string | null;
}

interface Run {
  readonly name: string;
  readonly about: string;
  /** The test of the engine this case restates, where there is one. */
  readonly mirrors?: string;
  readonly questions: readonly SurveyQuestion[];
  readonly groups: readonly GroupSetting[];
  /** The minimum of the report template the run is bound to, or null where it has none. */
  readonly templateMinimum: number | null;
  readonly people: Readonly<Record<string, Person>>;
  readonly ratees: readonly string[];
  readonly assignments: readonly Assignment[];
}

// ─── Running the engine ─────────────────────────────────────────────────────

const ANONYMOUS: readonly Group[] = ['PEER', 'DIRECT_REPORT'];
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** What the inputs reader hands the rule for one reviewee, as the engine's own example does. */
function inputOf(run: Run, ratee: string, groups: readonly CheckedGroup[]) {
  return {
    rateeId: ratee,
    groups: groups.map((setting): GroupInput => {
      const responses = run.assignments.filter(
        (assignment) =>
          assignment.submitted &&
          assignment.ratee === ratee &&
          assignment.group === setting.raterGroupType,
      );
      return 'minimum' in setting
        ? {
            raterGroupType: setting.raterGroupType,
            minimum: setting.minimum,
            responses: responses.map(({ answers }) => ({ answers })),
          }
        : {
            raterGroupType: setting.raterGroupType,
            responses: responses.map(({ rater, answers }) => ({
              raterId: rater,
              answers,
            })),
          };
    }),
  };
}

/** The groups of the run under the effective minimum: the larger of the run's and the template's. */
function effectiveGroups(run: Run): CheckedGroup[] {
  return checkSettings(run.groups).map((group) =>
    'minimum' in group
      ? {
          ...group,
          minimum: Math.max(group.minimum, run.templateMinimum ?? 0),
        }
      : group,
  );
}

/** What a report shows for every question and group of one reviewee: a released cell or the marker in its place. */
function markersOf(
  rows: RateeRows,
  groups: readonly CheckedGroup[],
  questions: readonly SurveyQuestion[],
) {
  return groups.flatMap((setting) => {
    const stored = rows.groups.find(
      (row) => row.raterGroupType === setting.raterGroupType,
    );
    if (!stored) {
      throw new Error('The engine gave no row for a group the run uses.');
    }
    // The group as a report states it, so that the engine's own markerFor decides.
    const group: any =
      'minimum' in setting
        ? stored.outcome === 'SHOWN'
          ? {
              raterGroupType: setting.raterGroupType,
              outcome: 'SHOWN',
              responseCount: stored.responseCount,
              minimum: setting.minimum,
            }
          : {
              raterGroupType: setting.raterGroupType,
              outcome: 'WITHHELD',
              reason: 'TOO_FEW_RESPONSES',
              minimum: setting.minimum,
            }
        : stored.outcome === 'SHOWN'
          ? {
              raterGroupType: setting.raterGroupType,
              outcome: 'SHOWN',
              responseCount: stored.responseCount,
              rater: { id: stored.attributedRaterId, displayName: '' },
            }
          : { raterGroupType: setting.raterGroupType, outcome: 'NO_RESPONSE' };
    return questions.map((question) => {
      const cell = rows.cells.find(
        (row) =>
          row.raterGroupType === setting.raterGroupType &&
          row.questionId === question.id,
      );
      const released =
        group.outcome === 'SHOWN' &&
        cell !== undefined &&
        !cell.withheld &&
        (cell.answerCount ?? 0) > 0;
      if (released) {
        return {
          questionId: question.id as string,
          raterGroupType: setting.raterGroupType,
          outcome: 'RELEASED',
        };
      }
      const { raterGroupType, ...marker } = markerFor(group) as any;
      return { questionId: question.id as string, raterGroupType, ...marker };
    });
  });
}

/**
 * A check of the generator against the engine's second way to the same
 * answer: results stored at the run's own minimum and then raised by the
 * template (apply-cell-rules) must withhold exactly the groups that computing
 * at the effective minimum withholds.
 */
function checkRaised(run: Run, ratee: string, atEffective: RateeRows): void {
  if (run.templateMinimum === null) {
    return;
  }
  const own = checkSettings(run.groups);
  const stored = computeRatee(
    inputOf(run, ratee, own),
    run.questions,
    () => 0,
  );
  for (const setting of own) {
    if (!('minimum' in setting)) {
      continue;
    }
    const row = stored.groups.find(
      (each) => each.raterGroupType === setting.raterGroupType,
    );
    const group: any =
      row?.outcome === 'SHOWN'
        ? {
            raterGroupType: setting.raterGroupType,
            outcome: 'SHOWN',
            responseCount: row.responseCount,
            minimum: setting.minimum,
          }
        : {
            raterGroupType: setting.raterGroupType,
            outcome: 'WITHHELD',
            reason: 'TOO_FEW_RESPONSES',
            minimum: setting.minimum,
          };
    const raised = raisedGroup(group, run.templateMinimum);
    const direct = atEffective.groups.find(
      (each) => each.raterGroupType === setting.raterGroupType,
    );
    if (raised.outcome !== direct?.outcome) {
      throw new Error(
        `${run.name}: raising by the template and computing at the effective minimum disagree.`,
      );
    }
  }
}

function expectedOf(run: Run) {
  const groups = effectiveGroups(run);
  try {
    let excluded = 0;
    const ratees = run.ratees.map((ratee) => {
      const rows = computeRatee(
        inputOf(run, ratee, groups),
        run.questions,
        () => 0,
      );
      checkRaised(run, ratee, rows);
      excluded += rows.excluded;
      return {
        ratee,
        groups: rows.groups.map((row) => {
          const setting = groups.find(
            (each) => each.raterGroupType === row.raterGroupType,
          );
          return {
            raterGroupType: row.raterGroupType,
            outcome: row.outcome,
            responseCount: row.responseCount,
            attributedRater: row.attributedRaterId,
            minimum: setting && 'minimum' in setting ? setting.minimum : null,
          };
        }),
        cells: rows.cells.map((cell) => {
          const question = run.questions.find(
            ({ id }) => id === cell.questionId,
          );
          const anonymous = ANONYMOUS.includes(cell.raterGroupType as Group);
          return {
            questionId: cell.questionId,
            raterGroupType: cell.raterGroupType,
            withheld: cell.withheld,
            answerCount: cell.answerCount,
            mean: cell.mean,
            median: cell.median,
            mode: cell.mode,
            ratingCounts:
              question?.type === 'RATING' ? cell.distribution : null,
            optionCounts: question?.type === 'MCQ' ? cell.distribution : null,
            // The stored order of an anonymous group's comments is drawn; the
            // case keeps them in the order of their text and the test sorts
            // what it reads the same way.
            comments:
              cell.comments === null
                ? null
                : anonymous
                  ? [...cell.comments].sort(byText)
                  : cell.comments,
          };
        }),
        markers: markersOf(rows, groups, run.questions),
      };
    });
    return { status: 'COMPUTED', failureReason: null, excluded, ratees };
  } catch (error) {
    if (error instanceof MoreThanOneIdentifiedResponse) {
      return {
        status: 'FAILED',
        failureReason: REASONS.moreThanOneResponse(
          run.people[error.rateeId].displayName,
          error.raterGroupType,
        ),
        excluded: null,
        ratees: [],
      };
    }
    throw error;
  }
}

// ─── Building the runs ──────────────────────────────────────────────────────

const ENGINE_PEOPLE: Readonly<Record<string, Person>> = Object.fromEntries(
  Object.entries(DISPLAY_NAMES).map(([label, displayName]) => [
    label,
    {
      displayName,
      manager: (MANAGERS as Record<string, string | undefined>)[label] ?? null,
    },
  ]),
);

const RATERS = ['ben', 'chet', 'devi', 'ethan', 'gita', 'harlan'];
const OTHERS = ['imran', 'jodie', 'kumar', 'latha'];

const sent = (
  rater: string,
  ratee: string,
  group: Group,
  ...answers: StoredAnswer[]
): Assignment => ({ rater, ratee, group, submitted: true, answers });
const saved = (
  rater: string,
  ratee: string,
  group: Group,
  ...answers: StoredAnswer[]
): Assignment => ({ rater, ratee, group, submitted: false, answers });

/** One of the engine's own example cycles, as a case. */
function ofExample(
  name: string,
  about: string,
  mirrors: string,
  cycle: ExampleCycle,
  templateMinimum: number | null = null,
): Run {
  return {
    name,
    about,
    mirrors,
    questions: surveyShapeOf(cycle.definition).questions,
    groups: cycle.groups,
    templateMinimum,
    people: ENGINE_PEOPLE,
    ratees: cycle.ratees,
    assignments: cycle.assignments.map((assignment) => ({
      rater: assignment.rater,
      ratee: assignment.ratee,
      group: assignment.group,
      submitted: assignment.submitted,
      answers: assignment.answers,
    })),
  };
}

/** A run about Aisha alone. */
function about(
  name: string,
  words: string,
  questions: readonly SurveyQuestion[],
  assignments: readonly Assignment[],
  given: {
    minimum?: number;
    templateMinimum?: number | null;
    groups?: readonly GroupSetting[];
    people?: Readonly<Record<string, Person>>;
    ratees?: readonly string[];
    mirrors?: string;
  } = {},
): Run {
  return {
    name,
    about: words,
    mirrors: given.mirrors,
    questions: surveyShapeOf(definitionOf(questions)).questions,
    groups: given.groups ?? fourGroups(given.minimum ?? 3),
    templateMinimum: given.templateMinimum ?? null,
    people: given.people ?? ENGINE_PEOPLE,
    ratees: given.ratees ?? ['aisha'],
    assignments,
  };
}

// The questions and answers of the engine's boundary table.
const TABLE = [
  ratingQuestion(1, { isRequired: false }),
  choiceQuestion(2),
  textQuestion(3),
  ratingQuestion(4),
];
const answerTo = (question: number, index: number): StoredAnswer =>
  question === 1
    ? rated(1, (index % 5) + 1)
    : question === 2
      ? chose(2, (index % 3) + 1)
      : wrote(3, `Comment number ${index}.`);
const KINDS: Readonly<Record<number, string>> = {
  1: 'rating',
  2: 'choice',
  3: 'comment',
};

function boundaryRuns(): Run[] {
  const runs: Run[] = [];
  for (const minimum of [3, 5]) {
    for (const responses of [minimum - 1, minimum, minimum + 1]) {
      runs.push(
        about(
          `group-of-${responses}-at-minimum-${minimum}`,
          `A peer group of ${responses} at a minimum of ${minimum}: ${responses < minimum ? 'withheld whole, no count kept' : 'shown with its count'}.`,
          TABLE,
          RATERS.slice(0, responses).map((rater, index) =>
            sent(
              rater,
              'aisha',
              'PEER',
              answerTo(1, index),
              answerTo(2, index),
              answerTo(3, index),
              rated(4, 4),
            ),
          ),
          {
            minimum,
            mirrors:
              'compute-ratee.boundaries.anonymity.spec.ts: group boundary',
          },
        ),
      );
    }
    for (const question of [1, 2, 3]) {
      for (const answers of [minimum - 1, minimum, minimum + 1]) {
        runs.push(
          about(
            `${KINDS[question]}-answered-by-${answers}-at-minimum-${minimum}`,
            `A shown group of ${minimum + 1} direct reports in which ${answers} answered the ${KINDS[question]} question, at a minimum of ${minimum}.`,
            TABLE,
            RATERS.slice(0, minimum + 1).map((rater, index) =>
              sent(
                rater,
                'aisha',
                'DIRECT_REPORT',
                rated(4, 4),
                ...(index < answers ? [answerTo(question, index)] : []),
              ),
            ),
            {
              minimum,
              mirrors:
                'compute-ratee.boundaries.anonymity.spec.ts: question boundary',
            },
          ),
        );
      }
    }
  }
  return runs;
}

const Q_RATING = ratingQuestion(1);
const Q_TEXT = textQuestion(2);
const Q_CHOICE = choiceQuestion(3);
const Q_MANY = choiceQuestion(4, { allowsMultiple: true });
const Q_STEPPED = ratingQuestion(5, {
  scale: { min: 0, max: 10, step: 5, minLabel: null, maxLabel: null },
});
const MIXED = [Q_RATING, Q_TEXT, Q_CHOICE, Q_MANY, Q_STEPPED];

function ruleRuns(): Run[] {
  const peers = (
    values: readonly number[],
    group: Group = 'PEER',
  ): Assignment[] =>
    values.map((value, index) =>
      sent(RATERS[index], 'aisha', group, rated(1, value)),
    );
  return [
    about(
      'self-only',
      'Only the reviewee answered: the self group is shown and attributed, every other group has nothing.',
      MIXED,
      [
        sent(
          'aisha',
          'aisha',
          'SELF',
          rated(1, 4),
          wrote(2, COMMENTS.aishaSelf),
          chose(3, 2),
        ),
      ],
    ),
    about(
      'no-manager',
      'A reviewee with no manager on record, in a run without the manager group.',
      MIXED,
      [
        sent('latha', 'latha', 'SELF', rated(1, 5)),
        ...['imran', 'jodie', 'kumar'].map((rater, index) =>
          sent(rater, 'latha', 'PEER', rated(1, index + 2), chose(3, 1)),
        ),
      ],
      {
        ratees: ['latha'],
        groups: fourGroups().filter((group) => group.groupType !== 'MANAGER'),
      },
    ),
    about(
      'manager-only',
      'Only the manager answered, and skipped the comment: an identified cell nobody answered holds a count of nought and no figure.',
      MIXED,
      [sent('farah', 'aisha', 'MANAGER', rated(1, 2), chose(4, 1, 3))],
    ),
    about(
      'nobody-submitted',
      'Everything was saved and nothing submitted: no response, nothing withheld by number, no cell.',
      MIXED,
      [
        saved('aisha', 'aisha', 'SELF', rated(1, 4)),
        saved('farah', 'aisha', 'MANAGER', rated(1, 3)),
        ...RATERS.slice(0, 4).map((rater) =>
          saved(rater, 'aisha', 'DIRECT_REPORT', rated(1, 5)),
        ),
      ],
    ),
    about(
      'group-of-three-with-one-unsubmitted',
      'Three peers were assigned and two submitted: the third, saved only, counts for nothing.',
      MIXED,
      [
        sent('imran', 'aisha', 'PEER', rated(1, 4), wrote(2, 'First.')),
        sent('jodie', 'aisha', 'PEER', rated(1, 5), wrote(2, 'Second.')),
        saved('kumar', 'aisha', 'PEER', rated(1, 1), wrote(2, 'Third.')),
      ],
      { mirrors: 'compute-ratee.anonymity.spec.ts: C3' },
    ),
    about(
      'empty-submission-not-counted',
      'Three peers submitted, one of them with no answer at all: two responses, so the group is withheld.',
      MIXED,
      [
        sent('imran', 'aisha', 'PEER', rated(1, 4)),
        sent('jodie', 'aisha', 'PEER', rated(1, 5)),
        sent('kumar', 'aisha', 'PEER'),
      ],
    ),
    about(
      'only-rows-that-are-not-answers',
      'A submission whose every stored row is not an answer is no response; the rows are counted as excluded.',
      MIXED,
      [
        sent('imran', 'aisha', 'PEER', rated(1, 4)),
        sent('jodie', 'aisha', 'PEER', rated(1, 5)),
        sent('kumar', 'aisha', 'PEER', rated(1, 9), wrote(2, '   ')),
        sent('aisha', 'aisha', 'SELF', rated(1, 0)),
      ],
    ),
    about(
      'answer-to-unknown-question-excluded',
      'A stored row for a question the frozen version does not have is excluded and changes nothing else.',
      MIXED,
      [
        ...RATERS.slice(0, 3).map((rater, index) =>
          sent(
            rater,
            'aisha',
            'DIRECT_REPORT',
            rated(1, index + 3),
            rated(99, 5),
          ),
        ),
      ],
    ),
    about(
      'rating-off-the-scale-excluded',
      'Ratings above the scale, below it and between its steps are not answers.',
      MIXED,
      [
        sent('ben', 'aisha', 'DIRECT_REPORT', rated(1, 5), rated(5, 5)),
        sent('chet', 'aisha', 'DIRECT_REPORT', rated(1, 6), rated(5, 10)),
        sent('devi', 'aisha', 'DIRECT_REPORT', rated(1, 4), rated(5, 3)),
        sent('ethan', 'aisha', 'DIRECT_REPORT', rated(1, 3), rated(5, 0)),
        sent('gita', 'aisha', 'DIRECT_REPORT', rated(1, 0), rated(5, -5)),
      ],
    ),
    about(
      'choices-that-are-not-answers-excluded',
      'A choice not on offer, the same choice twice, two choices where one is allowed, an empty list and text that is not a list are not answers.',
      MIXED,
      [
        sent('ben', 'aisha', 'DIRECT_REPORT', rated(1, 5), chose(3, 1)),
        sent('chet', 'aisha', 'DIRECT_REPORT', rated(1, 4), chose(3, 1, 2)),
        sent('devi', 'aisha', 'DIRECT_REPORT', rated(1, 4), chose(3, 9)),
        sent('ethan', 'aisha', 'DIRECT_REPORT', rated(1, 3), {
          ...chose(4, 1),
          selectedOptionIds: JSON.stringify([optionId(41), optionId(41)]),
        }),
        sent('gita', 'aisha', 'DIRECT_REPORT', rated(1, 2), {
          ...chose(3, 1),
          selectedOptionIds: '[]',
        }),
        sent('harlan', 'aisha', 'DIRECT_REPORT', rated(1, 1), {
          ...chose(3, 1),
          selectedOptionIds: 'not a list',
        }),
      ],
    ),
    about(
      'answer-of-the-wrong-kind-excluded',
      'A comment stored against a rating question and a rating stored against a comment question are not answers.',
      MIXED,
      [
        sent('ben', 'aisha', 'DIRECT_REPORT', rated(1, 5), rated(2, 3)),
        sent('chet', 'aisha', 'DIRECT_REPORT', rated(1, 4), wrote(2, 'Fine.')),
        sent('devi', 'aisha', 'DIRECT_REPORT', wrote(1, 'Five'), rated(3, 1)),
        sent('ethan', 'aisha', 'DIRECT_REPORT', rated(1, 3)),
      ],
    ),
    about(
      'comments-of-white-space-excluded',
      'Comments of spaces, tabs, line breaks and no-break spaces say nothing and are not answers.',
      MIXED,
      [
        sent('ben', 'aisha', 'DIRECT_REPORT', rated(1, 5), wrote(2, ' \t\n ')),
        sent(
          'chet',
          'aisha',
          'DIRECT_REPORT',
          rated(1, 4),
          wrote(2, '  　'),
        ),
        sent('devi', 'aisha', 'DIRECT_REPORT', rated(1, 4), wrote(2, ' x ')),
        sent('ethan', 'aisha', 'DIRECT_REPORT', rated(1, 3), wrote(2, '.')),
        sent(
          'gita',
          'aisha',
          'DIRECT_REPORT',
          rated(1, 3),
          wrote(2, 'Café, naïve, ☃'),
        ),
      ],
    ),
    about(
      'partial-answers',
      'Five peers each answered a different part: every question is judged by the number who answered it.',
      MIXED,
      [
        sent(
          'ben',
          'aisha',
          'PEER',
          rated(1, 5),
          wrote(2, 'One.'),
          chose(3, 1),
        ),
        sent('chet', 'aisha', 'PEER', rated(1, 4), wrote(2, 'Two.')),
        sent('devi', 'aisha', 'PEER', rated(1, 4), chose(3, 2), chose(4, 1, 2)),
        sent('ethan', 'aisha', 'PEER', wrote(2, 'Three.'), chose(4, 2, 3)),
        sent('gita', 'aisha', 'PEER', rated(5, 10), chose(4, 3)),
      ],
    ),
    about(
      'identified-partial-answers',
      'The reviewee and the manager each skipped questions: their groups are shown, and a skipped question is a cell with nothing in it, never withheld.',
      MIXED,
      [
        sent('aisha', 'aisha', 'SELF', wrote(2, COMMENTS.aishaSelf)),
        sent('farah', 'aisha', 'MANAGER', rated(5, 5), chose(3, 3)),
      ],
    ),
    about(
      'mode-tie',
      'Two values tie for the most common: the smaller wins.',
      [Q_RATING],
      peers([5, 2, 5, 2, 3]),
    ),
    about(
      'mode-three-way-tie',
      'Every value is given once: the smallest is the most common.',
      [Q_RATING],
      peers([4, 2, 5]),
    ),
    about(
      'median-even-count',
      'Four ratings: the middle is the average of the two middle ones, here 3.5.',
      [Q_RATING],
      peers([2, 5, 3, 4]),
    ),
    about(
      'median-odd-count',
      'Five ratings: the middle one.',
      [Q_RATING],
      peers([1, 5, 2, 5, 4]),
    ),
    about(
      'mean-not-rounded',
      'Ratings of 1, 2 and 2: the average is kept unrounded.',
      [Q_RATING],
      peers([1, 2, 2]),
    ),
    about(
      'mean-of-sixths',
      'Six ratings whose average does not end: kept unrounded.',
      [Q_RATING],
      peers([1, 1, 2, 3, 5, 5], 'DIRECT_REPORT'),
    ),
    about(
      'stepped-scale',
      'A scale of 0 to 10 in steps of 5: counts for 0, 5 and 10 and for nothing between.',
      [Q_STEPPED],
      RATERS.slice(0, 4).map((rater, index) =>
        sent(rater, 'aisha', 'PEER', rated(5, [0, 5, 10, 10][index])),
      ),
    ),
    about(
      'mcq-option-counts',
      'A single choice among four peers: one count for each option on offer, nought included.',
      [Q_CHOICE],
      RATERS.slice(0, 4).map((rater, index) =>
        sent(rater, 'aisha', 'PEER', chose(3, [1, 1, 3, 1][index])),
      ),
    ),
    about(
      'mcq-several-choices',
      'Several choices allowed: the counts add up to more than the number who answered.',
      [Q_MANY],
      [
        sent('ben', 'aisha', 'PEER', chose(4, 1, 2, 3)),
        sent('chet', 'aisha', 'PEER', chose(4, 2)),
        sent('devi', 'aisha', 'PEER', chose(4, 3, 1)),
        sent('aisha', 'aisha', 'SELF', chose(4, 2, 3)),
      ],
    ),
    about(
      'comments-per-group-never-pooled',
      'Two peer comments and two direct-report comments: four exist and none is released.',
      [Q_RATING, Q_TEXT],
      [
        sent('imran', 'aisha', 'PEER', rated(1, 4), wrote(2, 'Peer one.')),
        sent('jodie', 'aisha', 'PEER', rated(1, 4), wrote(2, 'Peer two.')),
        sent(
          'ben',
          'aisha',
          'DIRECT_REPORT',
          rated(1, 4),
          wrote(2, 'Report one.'),
        ),
        sent(
          'chet',
          'aisha',
          'DIRECT_REPORT',
          rated(1, 4),
          wrote(2, 'Report two.'),
        ),
      ],
      { mirrors: 'compute-ratee.anonymity.spec.ts: C6' },
    ),
    about(
      'comments-of-two-shown-groups-kept-apart',
      'Three peers and three direct reports each wrote: each group keeps its own three comments.',
      [Q_RATING, Q_TEXT],
      [
        ...OTHERS.slice(0, 3).map((rater, index) =>
          sent(
            rater,
            'aisha',
            'PEER',
            rated(1, 4),
            wrote(2, `Peer ${index + 1}.`),
          ),
        ),
        ...RATERS.slice(0, 3).map((rater, index) =>
          sent(
            rater,
            'aisha',
            'DIRECT_REPORT',
            rated(1, 3),
            wrote(2, `Report ${index + 1}.`),
          ),
        ),
      ],
    ),
    about(
      'the-same-comment-three-times',
      'Three direct reports wrote the same words: three comments are kept, not one.',
      [Q_TEXT],
      RATERS.slice(0, 3).map((rater) =>
        sent(rater, 'aisha', 'DIRECT_REPORT', wrote(2, 'Keep going.')),
      ),
    ),
    about(
      'numbers-never-added-across-groups',
      'Two peers and two direct reports are four reviewers and release nothing.',
      TABLE,
      RATERS.slice(0, 4).map((rater, index) =>
        sent(
          rater,
          'aisha',
          index < 2 ? 'PEER' : 'DIRECT_REPORT',
          answerTo(1, index),
          answerTo(3, index),
          rated(4, 4),
        ),
      ),
      {
        mirrors:
          'compute-ratee.boundaries.anonymity.spec.ts: never added across rater groups',
      },
    ),
    about(
      'numbers-never-added-across-questions',
      'Two answers to each of two questions release neither.',
      TABLE,
      RATERS.slice(0, 4).map((rater, index) =>
        sent(
          rater,
          'aisha',
          'PEER',
          rated(4, 4),
          index < 2 ? answerTo(1, index) : answerTo(3, index),
        ),
      ),
      {
        mirrors:
          'compute-ratee.boundaries.anonymity.spec.ts: never added across questions',
      },
    ),
    about(
      'group-nobody-was-assigned-to',
      'A group the run uses and nobody was assigned to reads as one in which too few responded.',
      [Q_RATING],
      [sent('aisha', 'aisha', 'SELF', rated(1, 4))],
      { mirrors: 'compute-ratee.anonymity.spec.ts: C12' },
    ),
    about(
      'run-of-peers-only',
      'A run that uses the peer group alone.',
      [Q_RATING, Q_TEXT],
      RATERS.slice(0, 3).map((rater, index) =>
        sent(rater, 'aisha', 'PEER', rated(1, index + 1), wrote(2, 'Yes.')),
      ),
      { groups: fourGroups().filter((group) => group.groupType === 'PEER') },
    ),
    about(
      'two-manager-responses',
      'Two submitted manager responses about one reviewee: the computation fails with the reason and stores nothing.',
      [Q_RATING],
      [
        sent('farah', 'aisha', 'MANAGER', rated(1, 4)),
        sent('latha', 'aisha', 'MANAGER', rated(1, 2)),
        ...RATERS.slice(0, 3).map((rater) =>
          sent(rater, 'aisha', 'DIRECT_REPORT', rated(1, 5)),
        ),
      ],
    ),
    about(
      'second-manager-response-says-nothing',
      'Two submitted manager assignments, one of them with no answer: one response, attributed to the one who answered.',
      [Q_RATING],
      [
        sent('farah', 'aisha', 'MANAGER'),
        sent('latha', 'aisha', 'MANAGER', rated(1, 2)),
      ],
    ),
  ];
}

function templateRuns(): Run[] {
  const reports = (count: number, skipping = 0): Assignment[] =>
    RATERS.slice(0, count).map((rater, index) =>
      sent(
        rater,
        'aisha',
        'DIRECT_REPORT',
        rated(1, (index % 5) + 1),
        ...(index < count - skipping ? [wrote(2, `Comment ${index + 1}.`)] : []),
      ),
    );
  const QUESTIONS = [Q_RATING, Q_TEXT];
  return [
    about(
      'template-raises-minimum',
      'The run asks for 3 and its template for 5: a group of 4 is withheld under 5.',
      QUESTIONS,
      reports(4),
      { minimum: 3, templateMinimum: 5 },
    ),
    about(
      'template-minimum-met',
      'The run asks for 3 and its template for 5: a group of 5 is shown.',
      QUESTIONS,
      reports(5),
      { minimum: 3, templateMinimum: 5 },
    ),
    about(
      'template-minimum-withholds-a-question',
      'The run asks for 3 and its template for 4: in a shown group of 5, a question 3 answered is withheld.',
      QUESTIONS,
      reports(5, 2),
      { minimum: 3, templateMinimum: 4 },
    ),
    about(
      'template-below-the-run',
      'The run asks for 5 and its template for 3: the run stands, and a group of 4 is withheld.',
      QUESTIONS,
      reports(4),
      { minimum: 5, templateMinimum: 3 },
    ),
    about(
      'template-equal-to-the-run',
      'The run and its template both ask for 4: a group of 4 is shown, one of 3 would not be.',
      QUESTIONS,
      [
        ...reports(4),
        ...OTHERS.slice(0, 3).map((rater) =>
          sent(rater, 'aisha', 'PEER', rated(1, 3)),
        ),
      ],
      { minimum: 4, templateMinimum: 4 },
    ),
    about(
      'template-without-a-minimum',
      'A template of the workspace that sets no minimum: the run decides alone.',
      QUESTIONS,
      reports(3),
      { minimum: 3, templateMinimum: null },
    ),
    about(
      'template-leaves-identified-groups-alone',
      'A template minimum of 6 withholds every anonymous group here and never an identified one.',
      QUESTIONS,
      [
        sent('aisha', 'aisha', 'SELF', rated(1, 4), wrote(2, COMMENTS.aishaSelf)),
        sent('farah', 'aisha', 'MANAGER', rated(1, 3)),
        ...reports(5),
      ],
      { minimum: 3, templateMinimum: 6 },
    ),
  ];
}

/** A small seeded generator, so that the large case is the same on every machine. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** The largest case: a run at the plan's ceilings of 40 reviewees and 400 assignments. */
function largestRun(): Run {
  const next = seeded(360);
  const labels = Array.from(
    { length: 50 },
    (_, at) => `p${String(at + 1).padStart(2, '0')}`,
  );
  // Person n reports to person n + 1; the last ten report to nobody.
  const people: Record<string, Person> = Object.fromEntries(
    labels.map((label, at) => [
      label,
      {
        displayName: `Person ${String(at + 1).padStart(2, '0')}`,
        manager: at < 40 ? labels[at + 1] : null,
      },
    ]),
  );
  const questions: SurveyQuestion[] = [
    ...Array.from({ length: 6 }, (_, at) =>
      ratingQuestion(at + 1, { isRequired: at < 3 }),
    ),
    ...Array.from({ length: 2 }, (_, at) =>
      ratingQuestion(at + 7, {
        scale: { min: 1, max: 7, step: 1, minLabel: null, maxLabel: null },
        isRequired: false,
      }),
    ),
    textQuestion(9),
    textQuestion(10),
    choiceQuestion(11),
    choiceQuestion(12, { allowsMultiple: true }),
  ];
  const answersOf = (ratee: number, rater: number): StoredAnswer[] => {
    const answers: StoredAnswer[] = [];
    questions.forEach((question, at) => {
      // The first three are answered by all; the others by most.
      if (at >= 3 && next() < 0.2) {
        return;
      }
      const n = at + 1;
      if (question.type === 'RATING') {
        const top = question.scale.max;
        answers.push(rated(n, 1 + Math.floor(next() * top)));
      } else if (question.type === 'TEXT') {
        answers.push(
          wrote(n, `Reviewer ${rater} on reviewee ${ratee}, question ${n}.`),
        );
      } else if (question.allowsMultiple) {
        const chosen = [1, 2, 3].filter(() => next() < 0.5);
        answers.push(chose(n, ...(chosen.length > 0 ? chosen : [2])));
      } else {
        answers.push(chose(n, 1 + Math.floor(next() * 3)));
      }
    });
    return answers;
  };
  const assignments: Assignment[] = [];
  for (let ratee = 0; ratee < 40; ratee += 1) {
    const who = labels[ratee];
    const give = (rater: number, group: Group): void => {
      // About one review in ten was never submitted.
      const answers = answersOf(ratee, rater);
      assignments.push(
        next() < 0.1
          ? saved(labels[rater], who, group, ...answers)
          : sent(labels[rater], who, group, ...answers),
      );
    };
    give(ratee, 'SELF');
    give(ratee + 1, 'MANAGER');
    // Five peers and three direct reports, by position: who they are does not
    // matter to the rule, only that each reviews this reviewee once.
    for (let k = 2; k <= 6; k += 1) {
      give((ratee + k) % 50, 'PEER');
    }
    for (let k = 7; k <= 9; k += 1) {
      give((ratee + k) % 50, 'DIRECT_REPORT');
    }
  }
  return {
    name: 'largest-run-at-the-ceilings',
    about:
      'Forty reviewees, each reviewed by themselves, a manager, five peers and three direct reports: 400 assignments on twelve questions, some reviews never submitted and some questions skipped.',
    questions,
    groups: fourGroups(3),
    templateMinimum: null,
    people,
    ratees: labels.slice(0, 40),
    assignments,
  };
}

function allRuns(): Run[] {
  return [
    ofExample(
      'engine-cycle-a',
      'Cycle A of the engine: a shown group of four direct reports, a withheld group of two peers, a peer group of exactly three, comments, and a review never submitted.',
      'compute-ratee.anonymity.spec.ts: C1 to C4, C7',
      cycleA(),
    ),
    ofExample(
      'engine-cycle-a-three-direct-report-comments',
      'Cycle A with three direct-report comments: they are kept, in an order that says nothing of who wrote which.',
      'compute-ratee.anonymity.spec.ts: C8',
      cycleAWithThreeDirectReportComments(),
    ),
    ofExample(
      'engine-cycle-b',
      'Cycle B of the engine: a shown peer group of three in which one skipped a question, and a withheld group of two direct reports.',
      'compute-ratee.anonymity.spec.ts: C5',
      cycleB(),
    ),
    ofExample(
      'engine-two-scales',
      'The engine’s run with two rating scales.',
      'report examples: twoScalesCycle',
      twoScalesCycle(),
    ),
    ofExample(
      'engine-cycle-a-under-a-template-of-four',
      'Cycle A under a template that asks for four: the peer group of exactly three is now withheld, the four direct reports stay.',
      'apply-cell-rules.ts: raisedGroup',
      cycleA(),
      4,
    ),
    ...boundaryRuns(),
    ...ruleRuns(),
    ...templateRuns(),
    largestRun(),
  ];
}

// ─── The arithmetic alone ───────────────────────────────────────────────────

/** Lists of ratings and what the engine's statistics make of each, for the SQL of the same name. */
function statisticsCases() {
  const next = seeded(41);
  const scales = [
    { min: 1, max: 5, step: 1 },
    { min: 0, max: 10, step: 1 },
    { min: 0, max: 10, step: 5 },
    { min: 1, max: 7, step: 2 },
    { min: -2, max: 2, step: 1 },
  ];
  const lists: { scale: (typeof scales)[number]; ratings: number[] }[] = [
    { scale: scales[0], ratings: [4] },
    { scale: scales[0], ratings: [1, 5] },
    { scale: scales[0], ratings: [1, 2, 2] },
    { scale: scales[0], ratings: [5, 2, 5, 2, 3] },
    { scale: scales[0], ratings: [2, 5, 3, 4] },
    { scale: scales[0], ratings: [3, 3, 3, 3, 3, 3, 3] },
    { scale: scales[4], ratings: [-2, -1, 2] },
  ];
  for (let at = 0; at < 60; at += 1) {
    const scale = scales[at % scales.length];
    const values: number[] = [];
    for (let value = scale.min; value <= scale.max; value += scale.step) {
      values.push(value);
    }
    const length = 1 + Math.floor(next() * 12);
    lists.push({
      scale,
      ratings: Array.from(
        { length },
        () => values[Math.floor(next() * values.length)],
      ),
    });
  }
  return lists.map(({ scale, ratings }) => {
    const list = ratings as unknown as NonEmpty<number>;
    return {
      scale,
      ratings,
      mean: average(list),
      median: middleValue(list),
      mode: mostCommonValue(list),
      ratingCounts: distributionOver(list, scale),
    };
  });
}

// ─── Out ────────────────────────────────────────────────────────────────────

export function build(): Record<string, unknown> {
  const files: Record<string, unknown> = {};
  const runs = allRuns();
  const names = new Set(runs.map((run) => run.name));
  if (names.size !== runs.length) {
    throw new Error('Two cases share a name.');
  }
  for (const run of runs) {
    files[`${run.name}.json`] = {
      name: run.name,
      about: run.about,
      mirrors: run.mirrors ?? null,
      minimum:
        run.groups.find((group) => group.isAnonymous)?.minResponses ?? null,
      templateMinimum: run.templateMinimum,
      groups: run.groups.map((group) => group.groupType),
      questions: run.questions,
      people: run.people,
      ratees: run.ratees,
      // An answer is [question, number, comment, option list], as the three
      // columns of a stored row hold it.
      assignments: run.assignments.map((assignment) => ({
        ...assignment,
        answers: assignment.answers.map((answer) => [
          answer.questionId,
          answer.numericValue,
          answer.textValue,
          answer.selectedOptionIds,
        ]),
      })),
      expected: expectedOf(run),
    };
  }
  files['statistics.json'] = {
    name: 'statistics',
    about:
      'Lists of ratings and the average, middle, most common value and counts the engine gives for each.',
    lists: statisticsCases(),
  };
  return files;
}
