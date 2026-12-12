import {
  CYCLE_SORT_FIELDS,
  CYCLE_PURPOSE_VALUES,
  CYCLE_STATUSES,
  type CycleNotice,
  type IsoDateTime,
  type NoticeSeen,
  type SetCyclePurposeRequest,
  type CycleCompletionSummary,
  type CycleDetail,
  type CycleReadiness,
  type CycleSummary,
  type Page,
} from '@orbit360/contract';
import {
  cycleCompletionMapper,
  cycleDates,
  cycleMapper,
} from '@orbit360/engine';
import { invalid, notFound } from '../../answers';
import { read, write } from '../context';
import { cycleOf, cycleRefusal, detailOf } from '../logic/cycle-reads';
import { readinessOf } from '../logic/cycle-readiness';
import { assignmentsOf, countByStatus } from '../logic/cycles';
import {
  deleteOnOf,
  keptOf,
  noticesSeenOf,
  purposeOf,
} from '../logic/data-protection';
import { STAND_IN_PROVIDER } from '../logic/coach';
import { roleAtLeast } from '../logic/people';
import { oneOfThese, readBody } from '../logic/request-body';
import { siteSettingsOf } from './site-settings';
import {
  PAGING,
  byName,
  byText,
  holds,
  oneOf,
  orderOf,
  pageOf,
  pageWindow,
  readQuery,
  sortingBy,
  trueOrFalse,
} from '../../query';
import type { ModuleRoutes } from '../registry';
import type { CycleRow, ReadState } from '../state';
import { assignmentRoutes } from './cycles.assignments';
import { bindingRoutes } from './cycles.binding';
import { lifecycleRoutes } from './cycles.lifecycle';

/**
 * Cycles as an administrator runs them: a draft is created and configured,
 * its reviewees chosen and its assignments generated from the reporting line
 * and corrected by hand; it is activated once ready, closed, and its results
 * released. Reviewees and assignments change only while the cycle is a draft.
 * Closing computes the results by the engine's rule and stores them already
 * under the minimum; nothing of a result exists before that.
 */

/** A cycle as the engine's mapper reads a row of the list: dates as the database client would hand them over. */
export function summaryRowOf(
  state: ReadState,
  cycle: CycleRow,
): cycleMapper.CycleSummaryRow {
  const version = state.surveyVersions.find(
    ({ id }) => id === cycle.surveyVersionId,
  );
  if (!version) {
    throw new Error('A cycle is bound to a questionnaire version not kept.');
  }
  return {
    id: cycle.id,
    name: cycle.name,
    status: cycle.status,
    startDate: cycleDates.fromDateOnly(cycle.startDate),
    endDate: cycleDates.fromDateOnly(cycle.endDate),
    resultsStatus: cycle.resultsStatus,
    resultsComputedAt:
      cycle.resultsComputedAt === null
        ? null
        : new Date(cycle.resultsComputedAt),
    resultsReleased: cycle.resultsReleased,
    createdAt: new Date(cycle.createdAt),
    purpose: purposeOf(cycle),
    deleteOn: deleteOnOf(state, cycle),
    coach: cycle.coach === true,
    surveyVersion: {
      id: version.id,
      title: version.definition.title,
      versionNumber: version.versionNumber,
    },
  };
}

/** How many assignments a cycle has, and how many of them are submitted. */
export function assignmentCountsOf(
  state: ReadState,
  cycleId: string,
): cycleMapper.AssignmentCounts {
  const counts = countByStatus(assignmentsOf(state, cycleId));
  return {
    assignmentCount: counts.totalCount,
    submittedAssignmentCount: counts.submittedCount,
  };
}

export const cyclesRoutes: ModuleRoutes = {
  'GET /cycles': read(
    'HR_ADMIN',
    ({ state, query, today }): Page<CycleSummary> => {
      const asked = readQuery(query, {
        ...PAGING,
        ...sortingBy(CYCLE_SORT_FIELDS),
        status: oneOf(CYCLE_STATUSES),
        includeArchived: trueOrFalse,
      });
      if (asked.status !== undefined && asked.includeArchived !== undefined) {
        throw invalid(
          'includeArchived',
          'Send either status or includeArchived, not both.',
        );
      }
      // Most recently created first unless a sort is asked for.
      const { sort, direction } = orderOf(asked, {
        sort: 'createdAt',
        direction: 'desc',
      });
      const sign = direction === 'desc' ? -1 : 1;
      const compare = sort === 'name' ? byName : byText;
      const rows = state.cycles
        .filter((cycle) =>
          asked.status === undefined
            ? asked.includeArchived === true || cycle.status !== 'ARCHIVED'
            : cycle.status === asked.status,
        )
        .filter((cycle) => holds(cycle.name, asked.search))
        .sort(
          (a, b) =>
            sign * compare(a[sort], b[sort]) || sign * byText(a.id, b.id),
        )
        .map((cycle) =>
          cycleMapper.toCycleSummary(
            summaryRowOf(state, cycle),
            assignmentCountsOf(state, cycle.id),
            today,
          ),
        );
      return pageOf(rows, pageWindow(asked));
    },
  ),

  'GET /cycles/:cycleId': read(
    'HR_ADMIN',
    ({ state, params, today }): CycleDetail =>
      detailOf(state, cycleOf(state, params['cycleId']), today),
  ),

  // Everything activation would test. It changes nothing; a cycle that is
  // not a draft, an archived one included, is refused as not a draft.
  'GET /cycles/:cycleId/readiness': read(
    'HR_ADMIN',
    ({ state, params, today }): CycleReadiness => {
      const cycle = cycleOf(state, params['cycleId']);
      if (cycle.status !== 'DRAFT') {
        throw cycleRefusal('CYCLE_NOT_DRAFT', { status: cycle.status });
      }
      return readinessOf(state, cycle, today);
    },
  ),

  // Who has taken part, never what they said: counted when it is asked for,
  // from statuses alone.
  'GET /cycles/:cycleId/completion': read(
    'HR_ADMIN',
    ({ state, params }): CycleCompletionSummary => {
      const cycle = cycleOf(state, params['cycleId']);
      return cycleCompletionMapper.toCycleCompletionSummary(
        cycle.status,
        cycle.raterGroups.map(cycleMapper.toGroupInUse),
        assignmentsOf(state, cycle.id).map(
          ({ rateeId, raterGroupType, status }) => ({
            rateeId,
            raterGroupType,
            status,
            count: 1,
          }),
        ),
      );
    },
  ),

  // What the feedback is for. Fixed once the cycle starts.
  'PUT /cycles/:cycleId/purpose': write('HR_ADMIN', (context): CycleDetail => {
    const { state, params, today } = context;
    const cycle = cycleOf(state, params['cycleId']);
    if (cycle.status !== 'DRAFT') {
      throw cycleRefusal('CYCLE_NOT_DRAFT', { status: cycle.status });
    }
    const { purpose } = readBody<SetCyclePurposeRequest>(context.body, {
      purpose: oneOfThese(CYCLE_PURPOSE_VALUES),
    });
    const changed: CycleRow = { ...cycle, purpose };
    state.cycles = state.cycles.map((each) =>
      each.id === cycle.id ? changed : each,
    );
    return detailOf(state, changed, today);
  }),

  // What a reviewer or a reviewee of the cycle is told, and whether they have
  // read it. A cycle nobody gave a purpose has no notice to read here: it
  // answers as read since the cycle was made.
  'GET /cycles/:cycleId/notice': read(
    'SIGNED_IN',
    ({ state, params, me, now }): CycleNotice => {
      const cycle = cycleOf(state, params['cycleId']);
      const mine = assignmentsOf(state, cycle.id);
      const asReviewer = mine.some(({ raterId }) => raterId === me.id);
      const asReviewee = mine.some(({ rateeId }) => rateeId === me.id);
      if (!asReviewer && !asReviewee && !roleAtLeast(me.role, 'HR_ADMIN')) {
        throw notFound();
      }
      const kept = keptOf(state);
      const purpose = purposeOf(cycle);
      return {
        organisation: siteSettingsOf(state, now).companyName,
        cycleName: cycle.name,
        endDate: cycle.endDate,
        purpose,
        groups: cycle.raterGroups.map((group) => ({
          raterGroupType: cycleMapper.raterGroupTypeOf(group),
          isAnonymous: group.isAnonymous,
          minimum: group.minResponses,
        })),
        asReviewer,
        asReviewee,
        officer: kept.officer,
        retentionMonths: kept.retentionMonths,
        // A reviewer is told who runs the coach's model before the first answer is kept.
        coach: cycle.coach === true ? STAND_IN_PROVIDER : null,
        seenAt:
          purpose === null
            ? cycle.createdAt
            : (noticesSeenOf(state).find(
                (row) => row.cycleId === cycle.id && row.userId === me.id,
              )?.seenAt ?? null),
      };
    },
  ),

  'POST /cycles/:cycleId/notice/seen': write(
    'SIGNED_IN',
    ({ state, params, me, now }): NoticeSeen => {
      const cycle = cycleOf(state, params['cycleId']);
      const seen = noticesSeenOf(state);
      const before = seen.find(
        (row) => row.cycleId === cycle.id && row.userId === me.id,
      );
      if (before) {
        return { seenAt: before.seenAt };
      }
      const seenAt = now.toISOString() as IsoDateTime;
      state.settings = {
        ...state.settings,
        noticeSeen: [...seen, { cycleId: cycle.id, userId: me.id, seenAt }],
      };
      return { seenAt };
    },
  ),

  // Creating a draft, activating, closing and releasing.
  ...lifecycleRoutes,
  // Reviewees and assignments, which change only while the cycle is a draft.
  ...assignmentRoutes,
  // The report template the cycle is bound to.
  ...bindingRoutes,
};
