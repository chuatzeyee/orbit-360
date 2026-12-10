import type { ActiveCycleHome, AdminHome, CycleId } from '@orbit360/contract';
import type { IconName } from '../../../shared/ui';
import { NEXT_ACTION, SWITCH_CYCLE } from './dashboard-words';

// The next actions of the administrators' home. Each leads to
// the page that performs it; the home performs none itself. A page of another feature
// is at the address that feature's plan fixes.

/** A page that a next action leads to. */
export type NextPage =
  | 'OWING_LIST'
  | 'CHANGE_END_DATE'
  | 'CLOSE_CYCLE'
  | 'CONTINUE_DRAFT'
  | 'REPORTS'
  | 'CREATE_CYCLE'
  | 'SURVEYS'
  | 'ALL_CYCLES';

/**
 * Whether each page exists and works in this build. An action is drawn only when its
 * page is built: otherwise it is absent, never shown as unavailable. A
 * value is set to true in the change that has seen the page work, by the engineer who
 * saw it, as the navigation table is kept.
 */
export const PAGE_BUILT: Readonly<Record<NextPage, boolean>> = {
  // Not built yet.
  OWING_LIST: false,
  // Cycles: the cycle's page has no way to change an end date yet.
  CHANGE_END_DATE: false,
  // Cycles: /admin/cycles/:cycleId?action=close. The cycle's page does not read the action
  // yet; it opens with "Close cycle" as its one action. Seen closing a cycle against the
  // real API.
  CLOSE_CYCLE: true,
  // Cycles: the cycle's own page. Seen working: a draft with its readiness, activated.
  CONTINUE_DRAFT: true,
  // Reporting: the list of a cycle's reports, which carries the export control. Seen
  // working: the list, a report, and an export of each kind downloaded.
  REPORTS: true,
  // Cycles: the form for a new cycle, and the cycles list. Seen working: a cycle
  // created on a published survey version, and listed.
  CREATE_CYCLE: true,
  ALL_CYCLES: true,
  // Survey authoring: the survey list. Followed by hand: /admin/surveys loads and shows
  // its list, empty in the development data.
  SURVEYS: true,
};

export interface NextAction {
  readonly page: NextPage;
  /** Words that say where it goes. */
  readonly label: string;
  /** The address, as the router takes it. */
  readonly link: readonly string[];
  readonly query?: Readonly<Record<string, string>>;
}

const cyclePage = (id: CycleId): readonly string[] => ['/admin/cycles', id];
const owingList = (id: CycleId): readonly string[] => [
  '/admin/dashboard',
  id,
  'owing',
];

function forActive(view: ActiveCycleHome): readonly NextAction[] {
  const { id } = view.cycle;
  const seeAll: readonly NextAction[] =
    view.owingCount > 0
      ? [
          {
            page: 'OWING_LIST',
            label: NEXT_ACTION.seeAllOwing(view.owingCount),
            link: owingList(id),
          },
        ]
      : [];
  const changeEndDate: NextAction = {
    page: 'CHANGE_END_DATE',
    label: NEXT_ACTION.changeEndDate,
    link: cyclePage(id),
    query: { action: 'change-end-date' },
  };
  const close: NextAction = {
    page: 'CLOSE_CYCLE',
    label: NEXT_ACTION.close,
    link: cyclePage(id),
    query: { action: 'close' },
  };
  // Nothing closes by itself: once the end date has passed, closing comes first.
  return view.daysLeft < 0
    ? [close, changeEndDate, ...seeAll]
    : [...seeAll, changeEndDate, close];
}

/** Every action the view calls for, whether or not its page is built. */
function wanted({
  view,
  surveyVersionOnOffer,
}: AdminHome): readonly NextAction[] {
  if (view === null) {
    return surveyVersionOnOffer
      ? [
          {
            page: 'CREATE_CYCLE',
            label: NEXT_ACTION.createCycle,
            link: ['/admin/cycles/new'],
          },
        ]
      : [
          {
            page: 'SURVEYS',
            label: NEXT_ACTION.surveys,
            link: ['/admin/surveys'],
          },
        ];
  }
  switch (view.status) {
    case 'ACTIVE':
      return forActive(view);
    case 'DRAFT':
      return [
        {
          page: 'CONTINUE_DRAFT',
          label: NEXT_ACTION.continueDraft,
          link: cyclePage(view.cycle.id),
        },
      ];
    case 'CLOSED': {
      // One page for both: exports has no page from which an export starts.
      const link = ['/admin/reports', view.cycle.id];
      return [
        { page: 'REPORTS', label: NEXT_ACTION.readReports, link },
        { page: 'REPORTS', label: NEXT_ACTION.exportResults, link },
      ];
    }
  }
}

/** The next actions of the home as it stands, each only where its page is built. */
export function nextActions(
  home: AdminHome,
  built: Readonly<Record<NextPage, boolean>> = PAGE_BUILT,
): readonly NextAction[] {
  return wanted(home).filter(({ page }) => built[page]);
}

/** "See all 58 people": the full list narrowed to those who have not started; null where there is nothing more to see. */
export function seeNotStarted(
  view: ActiveCycleHome,
  built: Readonly<Record<NextPage, boolean>> = PAGE_BUILT,
): NextAction | null {
  return built.OWING_LIST && view.owingNotStartedCount > view.notStarted.length
    ? {
        page: 'OWING_LIST',
        label: NEXT_ACTION.seeAllOwing(view.owingNotStartedCount),
        link: owingList(view.cycle.id),
        query: { progress: 'NOT_STARTED' },
      }
    : null;
}

/** The way to the cycles list, where there are more cycles than the control for switching lists. */
export function allCycles(
  { cycleCounts, cycleChoices }: AdminHome,
  built: Readonly<Record<NextPage, boolean>> = PAGE_BUILT,
): NextAction | null {
  const notArchived =
    cycleCounts.draftCount + cycleCounts.activeCount + cycleCounts.closedCount;
  return built.ALL_CYCLES && notArchived > cycleChoices.length
    ? {
        page: 'ALL_CYCLES',
        label: SWITCH_CYCLE.allCycles,
        link: ['/admin/cycles'],
      }
    : null;
}

/** The icon of each page a next action leads to. */
const ICON: Readonly<Record<NextPage, IconName>> = {
  OWING_LIST: 'people',
  CHANGE_END_DATE: 'due',
  CLOSE_CYCLE: 'closed',
  CONTINUE_DRAFT: 'edit',
  REPORTS: 'report',
  CREATE_CYCLE: 'add',
  SURVEYS: 'survey',
  ALL_CYCLES: 'cycle',
};

/** The icon that goes with a next action's words. */
export function actionIcon(action: NextAction): IconName {
  return action.label === NEXT_ACTION.exportResults
    ? 'export-file'
    : ICON[action.page];
}
