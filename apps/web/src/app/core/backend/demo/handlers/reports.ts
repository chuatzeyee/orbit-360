import {
  ANONYMOUS_GROUP_TYPES,
  RATEE_REPORT_PAGE_SIZE,
  RATEE_REPORT_SORT_FIELDS,
  type CycleResultsDetail,
  type MyReportSummary,
  type Page,
  type RateeReportDetail,
  type RateeReportSummary,
  type ResultsNotRecomputableDetails,
  type TeamCycleReportsSummary,
  type UnpagedList,
} from '@orbit360/contract';
import { refuse } from '../../answers';
import { read, write } from '../context';
import { directoryRefOf, personRefOf, userOf } from '../logic/people';
import {
  buildReportOf,
  decideReleasedAccess,
  decideReportAccess,
  refusalOf,
  reportCycleOf,
  reportSubjectOf,
  requireResults,
  type ReportSubject,
} from '../logic/report-read';
import { storeResults } from '../logic/results';
import {
  PAGING,
  byName,
  byText,
  holds,
  orderOf,
  pageOf,
  pageWindow,
  readQuery,
  sortingBy,
} from '../../query';
import type { ModuleRoutes } from '../registry';
import type { CycleRow, ReadState, UserRow } from '../state';

/**
 * Reporting: the state of a cycle's results, the list of its reports, one
 * ratee's report, and the two lists of reports a person has to read. Who is
 * asking is the signed-in person and nothing the request supplies.
 */

const noSuchCycle = () => refusalOf('REPORT_NOT_FOUND', null);

function cycleOf(state: ReadState, cycleId: string): CycleRow {
  const cycle = state.cycles.find(({ id }) => id === cycleId);
  if (!cycle) {
    throw noSuchCycle();
  }
  return cycle;
}

/** The state of a cycle's results, as an administrator is sent it. It holds no result. */
function resultsDetailOf(
  state: ReadState,
  cycle: CycleRow,
): CycleResultsDetail {
  return {
    cycleId: cycle.id,
    cycleName: cycle.name,
    cycleStatus: cycle.status,
    closedAt: cycle.closedAt,
    rateeCount: state.cycleRatees.filter((row) => row.cycleId === cycle.id)
      .length,
    resultsStatus: cycle.resultsStatus,
    resultsComputedAt: cycle.resultsComputedAt,
    resultsFailureReason: cycle.resultsFailureReason,
    excludedAnswerCount:
      cycle.resultsComputedAt === null
        ? null
        : cycle.resultsExcludedAnswerCount,
    resultsReleased: cycle.resultsReleased,
    canRecompute:
      cycle.status === 'CLOSED' && cycle.resultsStatus !== 'COMPUTING',
  };
}

/** Every ratee of every cycle whose report this person would be given now, most recently closed first. */
function releasedTo(
  state: ReadState,
  readerId: string,
  theirs: (ratee: UserRow) => boolean,
): ReportSubject[] {
  return state.cycleRatees
    .flatMap((row) => reportSubjectOf(state, row.cycleId, row.userId) ?? [])
    .filter(
      (subject) =>
        theirs(subject.ratee) &&
        decideReleasedAccess(readerId, subject) === 'GIVEN',
    )
    .sort(
      (a, b) =>
        byText(b.cycle.closedAt ?? '', a.cycle.closedAt ?? '') ||
        byText(a.cycle.id, b.cycle.id),
    );
}

/** One row of the list of a cycle's reports: the ratee, their completion and the groups withheld entirely. */
function summaryOf(
  state: ReadState,
  cycle: CycleRow,
  ratee: UserRow,
): RateeReportSummary {
  const about = state.assignments.filter(
    (assignment) =>
      assignment.cycleId === cycle.id && assignment.rateeId === ratee.id,
  );
  return {
    ratee: directoryRefOf(state, ratee),
    completion: {
      submittedCount: about.filter(({ status }) => status === 'SUBMITTED')
        .length,
      assignedCount: about.length,
    },
    groupsNotShown: ANONYMOUS_GROUP_TYPES.filter((group) =>
      state.resultGroups.some(
        (row) =>
          row.cycleId === cycle.id &&
          row.rateeId === ratee.id &&
          row.raterGroupType === group &&
          row.outcome === 'WITHHELD',
      ),
    ),
  };
}

/** The share submitted, by which the list may be ordered; a ratee with none assigned orders as nought. */
const shareOf = ({ completion }: RateeReportSummary): number =>
  completion.assignedCount === 0
    ? 0
    : completion.submittedCount / completion.assignedCount;

export const reportsRoutes: ModuleRoutes = {
  'GET /reports/mine': read(
    'SIGNED_IN',
    ({ state, me }): UnpagedList<MyReportSummary> => ({
      items: releasedTo(state, me.id, (ratee) => ratee.id === me.id).map(
        ({ cycle, ratee }) => ({
          cycle: reportCycleOf(cycle),
          rateeId: ratee.id,
        }),
      ),
    }),
  ),

  'GET /reports/team': read(
    'SIGNED_IN',
    ({ state, me }): UnpagedList<TeamCycleReportsSummary> => {
      const rows = releasedTo(
        state,
        me.id,
        (ratee) => ratee.managerId === me.id,
      );
      const cycles = [...new Set(rows.map(({ cycle }) => cycle))];
      return {
        items: cycles.map((cycle) => ({
          cycle: reportCycleOf(cycle),
          ratees: rows
            .filter((row) => row.cycle === cycle)
            .map(({ ratee }) => ratee)
            .sort(
              (a, b) =>
                byName(a.displayName, b.displayName) || byText(a.id, b.id),
            )
            .map(personRefOf),
        })),
      };
    },
  ),

  'GET /reports/cycles/:cycleId': read(
    'HR_ADMIN',
    ({ state, params }): CycleResultsDetail =>
      resultsDetailOf(state, cycleOf(state, params['cycleId'])),
  ),

  'POST /reports/cycles/:cycleId/recompute': write(
    'HR_ADMIN',
    (context): CycleResultsDetail => {
      const { state, params } = context;
      const cycle = cycleOf(state, params['cycleId']);
      if (cycle.status !== 'CLOSED') {
        const details: ResultsNotRecomputableDetails = {
          cycleStatus: cycle.status,
        };
        throw refuse(
          'RESULTS_NOT_RECOMPUTABLE',
          'Results can be computed only for a closed cycle.',
          details,
        );
      }
      if (cycle.resultsStatus === 'COMPUTING') {
        throw refuse(
          'RESULTS_COMPUTATION_IN_PROGRESS',
          'The results are already being computed.',
        );
      }
      // There is no queue in a browser: the computation is done before the answer is given.
      storeResults(state, cycle.id, context.now);
      context.audit({
        action: 'RESULTS_RECOMPUTED',
        entityType: 'CYCLE',
        entityId: cycle.id,
        entityLabel: cycle.name,
      });
      return resultsDetailOf(state, cycleOf(state, cycle.id));
    },
  ),

  'GET /reports/cycles/:cycleId/ratees': read(
    'HR_ADMIN',
    ({ state, params, query }): Page<RateeReportSummary> => {
      const asked = readQuery(query, {
        ...PAGING,
        ...sortingBy(RATEE_REPORT_SORT_FIELDS),
      });
      const { sort, direction } = orderOf(asked, {
        sort: 'displayName',
        direction: 'asc',
      });
      const cycle = requireResults(
        state.cycles.find(({ id }) => id === params['cycleId']) ?? null,
      );
      const sign = direction === 'desc' ? -1 : 1;
      const rows = state.cycleRatees
        .filter((row) => row.cycleId === cycle.id)
        .flatMap((row) => userOf(state, row.userId) ?? [])
        .filter((ratee) => holds(ratee.displayName, asked.search))
        .map((ratee) => summaryOf(state, cycle, ratee))
        .sort((a, b) =>
          sort === 'displayName'
            ? sign * byName(a.ratee.displayName, b.ratee.displayName) ||
              byText(a.ratee.id, b.ratee.id)
            : sign * (shareOf(a) - shareOf(b)) ||
              byName(a.ratee.displayName, b.ratee.displayName) ||
              byText(a.ratee.id, b.ratee.id),
        );
      return pageOf(rows, pageWindow(asked, RATEE_REPORT_PAGE_SIZE));
    },
  ),

  'GET /reports/cycles/:cycleId/ratees/:rateeId': read(
    'SIGNED_IN',
    ({ state, params, me }): RateeReportDetail => {
      const subject = reportSubjectOf(
        state,
        params['cycleId'],
        params['rateeId'],
      );
      const decision = decideReportAccess(me, subject);
      if (decision !== 'GIVEN' || subject === null) {
        throw refusalOf(
          decision as Exclude<typeof decision, 'GIVEN'>,
          subject?.cycle ?? null,
        );
      }
      return buildReportOf(state, subject);
    },
  ),
};
