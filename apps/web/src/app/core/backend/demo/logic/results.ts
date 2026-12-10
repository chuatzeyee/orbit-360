import type {
  IsoDateTime,
  OptionCount,
  RatingCount,
  UserId,
} from '@orbit360/contract';
import {
  reportingComputeRatee,
  reportingFailureReasons,
  reportingSettingsCheck,
  reportingShuffle,
  reportingSurveyShape,
} from '@orbit360/engine';
import type {
  CycleRow,
  DemoState,
  ReadState,
  ResultCellRow,
  ResultGroupRow,
} from '../state';
import { userOf } from './people';

/**
 * A cycle's results, worked out by the engine's own rule and stored already
 * under the minimum: what must not be shown is not in what is kept. This is
 * the one place results are made: the seed, closing a cycle and computing
 * again all call it.
 */

type Draw = reportingShuffle.Draw;

interface Computed {
  readonly groups: readonly ResultGroupRow[];
  readonly cells: readonly ResultCellRow[];
  readonly excluded: number;
}

/** What the rule is given for one ratee: the submitted assignments by rater group, an anonymous group's without its raters. */
function inputOf(
  state: ReadState,
  cycle: CycleRow,
  rateeId: UserId,
  settings: readonly reportingSettingsCheck.CheckedGroup[],
): reportingComputeRatee.RateeInput {
  const groups = settings.map((setting): reportingComputeRatee.GroupInput => {
    const submitted = state.assignments.filter(
      (assignment) =>
        assignment.cycleId === cycle.id &&
        assignment.rateeId === rateeId &&
        assignment.raterGroupType === setting.raterGroupType &&
        assignment.status === 'SUBMITTED',
    );
    const answersOf = (assignmentId: string) =>
      state.responses.filter(
        (response) => response.assignmentId === assignmentId,
      );
    return 'minimum' in setting
      ? {
          raterGroupType: setting.raterGroupType,
          minimum: setting.minimum,
          responses: submitted.map(({ id }) => ({ answers: answersOf(id) })),
        }
      : {
          raterGroupType: setting.raterGroupType,
          responses: submitted.map(({ id, raterId }) => ({
            raterId,
            answers: answersOf(id),
          })),
        };
  });
  return { rateeId, groups };
}

/** One cell as it is kept: a distribution is rating counts or option counts, never empty. */
function cellRowOf(
  cycle: CycleRow,
  row: reportingComputeRatee.ResultCellRow,
): ResultCellRow {
  const counts =
    row.distribution !== null && row.distribution.length > 0
      ? row.distribution
      : null;
  const isOptions = counts !== null && 'optionId' in counts[0];
  return {
    cycleId: cycle.id,
    rateeId: row.rateeId as UserId,
    questionId: row.questionId,
    raterGroupType: row.raterGroupType,
    withheld: row.withheld,
    answerCount: row.answerCount,
    mean: row.mean,
    median: row.median,
    mode: row.mode,
    ratingCounts:
      counts !== null && !isOptions ? (counts as readonly RatingCount[]) : null,
    optionCounts: isOptions ? (counts as readonly OptionCount[]) : null,
    comments: row.comments,
  };
}

/** The rows of a cycle's results, from its submitted assignments. It throws what the engine throws for a cycle it refuses. */
export function computeResults(
  state: ReadState,
  cycle: CycleRow,
  draw: Draw,
): Computed {
  const settings = reportingSettingsCheck.checkSettings(cycle.raterGroups);
  const version = state.surveyVersions.find(
    ({ id }) => id === cycle.surveyVersionId,
  );
  if (!version) {
    throw new reportingFailureReasons.ComputationRefused(
      reportingFailureReasons.REASONS.surveyVersionUnreadable,
      'SURVEY_VERSION_UNREADABLE',
    );
  }
  const { questions } = reportingSurveyShape.surveyShapeOf(version.definition);
  const rows = state.cycleRatees
    .filter((ratee) => ratee.cycleId === cycle.id)
    .map(({ userId }) =>
      reportingComputeRatee.computeRatee(
        inputOf(state, cycle, userId, settings),
        questions,
        draw,
      ),
    );
  return {
    groups: rows.flatMap(({ groups }) =>
      groups.map((group) => ({
        cycleId: cycle.id,
        rateeId: group.rateeId as UserId,
        raterGroupType: group.raterGroupType,
        outcome: group.outcome,
        responseCount: group.responseCount,
        attributedRaterId: group.attributedRaterId as UserId | null,
      })),
    ),
    cells: rows.flatMap(({ cells }) =>
      cells.map((cell) => cellRowOf(cycle, cell)),
    ),
    excluded: rows.reduce((total, { excluded }) => total + excluded, 0),
  };
}

/** Why a computation failed, in words that name no rater and quote no answer. */
function reasonOf(state: ReadState, thrown: unknown): string {
  const { REASONS } = reportingFailureReasons;
  if (thrown instanceof reportingFailureReasons.ComputationRefused) {
    return thrown.reason;
  }
  if (thrown instanceof reportingFailureReasons.MoreThanOneIdentifiedResponse) {
    return REASONS.moreThanOneResponse(
      userOf(state, thrown.rateeId)?.displayName ?? 'A person',
      thrown.raterGroupType,
    );
  }
  throw thrown;
}

/**
 * Computes a cycle's results and puts them in place of any it had: the rows,
 * the state `COMPUTED` and the moment. Where the engine refuses the cycle the
 * earlier rows stand, the reason is recorded, and the state is `FAILED`
 * unless complete results were already in place.
 */
export function storeResults(
  draft: DemoState,
  cycleId: string,
  now: Date,
  draw: Draw = reportingShuffle.randomDraw,
): void {
  const cycle = draft.cycles.find(({ id }) => id === cycleId);
  if (!cycle) {
    throw new Error('Results were asked for a cycle that does not exist.');
  }
  const put = (changed: Partial<CycleRow>): void => {
    draft.cycles = draft.cycles.map((each) =>
      each.id === cycle.id ? { ...each, ...changed } : each,
    );
  };
  let computed: Computed;
  try {
    computed = computeResults(draft, cycle, draw);
  } catch (thrown) {
    put({
      resultsFailureReason: reasonOf(draft, thrown),
      resultsStatus: cycle.resultsComputedAt === null ? 'FAILED' : 'COMPUTED',
    });
    return;
  }
  draft.resultGroups = [
    ...draft.resultGroups.filter((row) => row.cycleId !== cycle.id),
    ...computed.groups,
  ];
  draft.resultCells = [
    ...draft.resultCells.filter((row) => row.cycleId !== cycle.id),
    ...computed.cells,
  ];
  put({
    resultsStatus: 'COMPUTED',
    resultsComputedAt: now.toISOString() as IsoDateTime,
    resultsFailureReason: null,
    resultsExcludedAnswerCount: computed.excluded,
  });
}
