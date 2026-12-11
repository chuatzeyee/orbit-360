import {
  RATEE_REPORT_SORT_FIELDS,
  type AdminHome,
  type AdminHomeView,
  type CycleDetail,
  type CycleId,
  type CycleStatus,
  type CycleSummary,
  type IsoDateTime,
  type RateeReportDetail,
} from '@orbit360/contract';
import { adminHomeCycleInView, cycleDates } from '@orbit360/engine';
import { notFound } from '../../answers';
import {
  PAGING,
  identifier,
  pageWindow,
  readQuery,
  sortingBy,
} from '../../query';
import {
  activeViewOf,
  cyclesForHome,
  homeCycleOf,
  type WirePerson,
} from '../adapters/admin-home';
import { everyRow, pageFrom } from '../adapters/lists';
import {
  frameOf,
  reportOf,
  type WireReport,
  type WireReportFrame,
} from '../adapters/reports';
import type { Asked, Built } from '../context';
import { everyAssignment } from './cycles';

const cycleId = (asked: Asked) => ({ cycle_id: asked.params['cycleId'] });

export const reportsMine: Built = (asked) => asked.call('reports_mine');

export const reportsTeam: Built = (asked) => asked.call('reports_team');

export const cycleReports: Built = (asked) =>
  asked.call('cycle_reports', cycleId(asked));

export const recomputeResults: Built = (asked) =>
  asked.call('recompute_results', cycleId(asked));

/** The reviewees of a run with results. The database searches, orders and pages. */
export const cycleReportRatees: Built = async (asked) => {
  const wanted = readQuery(asked.query, {
    ...PAGING,
    ...sortingBy(RATEE_REPORT_SORT_FIELDS),
  });
  const window = pageWindow(wanted);
  return pageFrom(
    await asked.call<{ readonly items: readonly unknown[]; readonly total: number }>(
      'cycle_report_ratees',
      {
        ...cycleId(asked),
        filter: JSON.stringify({ ...wanted, ...window }),
      },
    ),
    window,
  );
};

/**
 * One reviewee's report. The database decides who may read it and releases
 * only what may be shown; the engine lays those results out with the
 * questionnaire and the template the run is bound to.
 */
export const report: Built = async (asked): Promise<RateeReportDetail> => {
  const read = await asked.call<WireReportFrame & WireReport>('report_cells', {
    ...cycleId(asked),
    ratee_id: asked.params['rateeId'],
  });
  return reportOf(frameOf(read), read);
};

interface WireHome {
  /** Absent from a database older than the requests. */
  readonly openDataRequests?: number;
  readonly cycles: readonly CycleSummary[];
  readonly surveys: { readonly published: number };
}

async function viewOf(
  asked: Asked,
  summary: CycleSummary,
): Promise<AdminHomeView | null> {
  if (summary.status === 'ARCHIVED') {
    return null;
  }
  if (summary.status === 'DRAFT') {
    return { status: 'DRAFT', cycle: homeCycleOf(summary) };
  }
  const args = { cycle_id: summary.id };
  const cycle = await asked.call<CycleDetail>('cycle', args);
  if (summary.status === 'CLOSED') {
    if (cycle.closedAt === null) {
      throw new Error('A closed cycle holds no moment of closing.');
    }
    return {
      status: 'CLOSED',
      cycle: homeCycleOf(cycle),
      closedAt: cycle.closedAt,
      totalCount: cycle.assignmentCount,
      submittedCount: cycle.submittedAssignmentCount,
      resultsReleased: cycle.resultsReleased,
    };
  }
  const assignments = await everyAssignment(asked, args);
  const people = await everyRow<WirePerson>(asked, 'people', {});
  return activeViewOf(
    cycle,
    assignments,
    new Map(people.map((person) => [person.id, person])),
    cycleDates.todayInProductTime(asked.now),
  );
}

/**
 * The administrators' home. The database answers counts and the list of
 * runs; the run in view is then read with its assignments, and the figures
 * are folded here by the engine's rules.
 */
export const adminHome: Built = async (asked): Promise<AdminHome> => {
  const wanted = readQuery(asked.query, { cycleId: identifier<CycleId>() });
  const home = await asked.call<WireHome>('admin_home');
  const named =
    wanted.cycleId === undefined
      ? undefined
      : home.cycles.find(({ id }) => id === wanted.cycleId);
  if (wanted.cycleId !== undefined && named === undefined) {
    throw notFound();
  }
  const choices = cyclesForHome(home.cycles);
  const { cycle, archivedCycleNamed } = adminHomeCycleInView.cycleInView(
    named,
    choices[0],
  );
  const inState = (status: CycleStatus): number =>
    home.cycles.filter((each) => each.status === status).length;
  return {
    readAt: asked.now.toISOString() as IsoDateTime,
    today: cycleDates.todayInProductTime(asked.now),
    cycleCounts: {
      draftCount: inState('DRAFT'),
      activeCount: inState('ACTIVE'),
      closedCount: inState('CLOSED'),
      archivedCount: inState('ARCHIVED'),
    },
    cycleChoices: choices.map(({ id, name, status }) => ({
      id,
      name,
      status: status as Exclude<CycleStatus, 'ARCHIVED'>,
    })),
    // The platform has no withdrawal: a published questionnaire is on offer.
    surveyVersionOnOffer: home.surveys.published > 0,
    archivedCycleNamed,
    view: cycle === null ? null : await viewOf(asked, cycle),
    ...(typeof home.openDataRequests === 'number'
      ? { openDataRequests: home.openDataRequests }
      : {}),
  };
};
