import type {
  AddCycleRateesResult,
  AssignmentInvalidReason,
  CycleAssignmentSummary,
  CycleDetail,
  CycleStatus,
  InvalidAssignmentFinding,
  IsoDateTime,
  OfferedSurveyVersionSummary,
  PersonRef,
  RaterGroupType,
  SmallGroupFinding,
  SurveyVersionRef,
} from '@orbit360/contract';
import { formatDate, formatDateOnly, formatDateTime } from '../../../shared/ui';
import { type CycleStanding, resultsAreReady } from './cycle-actions';
import { RATER_GROUP_WORD } from './cycle-labels';

// Every heading, lede, button, dialog sentence and state line of the cycle screens, in
// one place where they can be read as a whole. The
// interface says reviewer and reviewee, names a rater group by its label, and never
// promises that anyone will be told anything: Orbit 360 sends no e-mail.

const NO_BREAK_SPACE = '\u00a0';

/** "1 reviewee", "2 reviewees": the figure with the singular for one. */
export function counted(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "604 of 956", bound so that it is never broken across two lines. */
export function outOf(part: number, whole: number): string {
  return [part, 'of', whole].join(NO_BREAK_SPACE);
}

/** A cycle's state inside a sentence: "this cycle is a draft". */
export const STATE_IN_A_SENTENCE: Readonly<Record<CycleStatus, string>> = {
  DRAFT: 'a draft',
  ACTIVE: 'active',
  CLOSED: 'closed',
  ARCHIVED: 'archived',
};

/** The people of a rater group, counted inside a sentence: "4 direct reports". */
const GROUP_COUNTED: Readonly<
  Record<RaterGroupType, readonly [string, string]>
> = {
  SELF: ['self', 'self'],
  MANAGER: ['manager', 'managers'],
  PEER: ['peer', 'peers'],
  DIRECT_REPORT: ['direct report', 'direct reports'],
};

/** "Team 360, version 2": the survey as frozen in the version. */
export function surveyOf(version: SurveyVersionRef): string {
  return `${version.title}, version ${version.versionNumber}`;
}

const pair = (assignment: CycleAssignmentSummary): string =>
  `${assignment.rater.displayName}'s feedback on ${assignment.ratee.displayName}`;

const INVALID_REASON: Readonly<
  Record<
    AssignmentInvalidReason,
    (assignment: CycleAssignmentSummary) => string
  >
> = {
  RATER_DEACTIVATED: ({ rater }) =>
    `${rater.displayName}'s account is deactivated`,
  RATEE_DEACTIVATED: ({ ratee }) =>
    `${ratee.displayName}'s account is deactivated`,
  RELATIONSHIP_NOT_HELD: () =>
    'the reporting line no longer matches',
};

/** An assignment that no longer satisfies the rules, with every reason. */
export function invalidAssignment(finding: InvalidAssignmentFinding): string {
  const { assignment, reasons } = finding;
  const why = reasons.map((reason) => INVALID_REASON[reason](assignment));
  return `${pair(assignment)}, ${RATER_GROUP_WORD[assignment.raterGroupType]}: ${why.join(', and ')}.`;
}

export const COMMON = {
  tryAgain: 'Try again',
  breadcrumb: 'Breadcrumb',
  toCycles: 'Cycles',
  deactivated: 'Deactivated',
} as const;

// ─── The state of a closed cycle's results ─────────

export type ResultsStanding = 'NOT_COMPUTED' | 'COMPUTING' | 'READY' | 'FAILED';

export function resultsStanding(cycle: CycleStanding): ResultsStanding {
  if (resultsAreReady(cycle)) {
    return 'READY';
  }
  return cycle.resultsStatus === 'COMPUTING' || cycle.resultsStatus === 'FAILED'
    ? cycle.resultsStatus
    : 'NOT_COMPUTED';
}

const RESULTS_SENTENCE: Readonly<Record<ResultsStanding, string>> = {
  NOT_COMPUTED: 'Results are not computed yet.',
  COMPUTING: 'Results are being computed.',
  READY: 'Results are ready.',
  FAILED: 'Results could not be computed.',
};

export const RESULTS = {
  heading: 'Results',
  standing: RESULTS_SENTENCE,
  /** The second line of a closed cycle's row: where its results stand, and whether released. */
  line: (cycle: CycleStanding): string =>
    cycle.resultsReleased
      ? 'Released. Reviewees can read their reports.'
      : `${RESULTS_SENTENCE[resultsStanding(cycle)]} Not released.`,
  computed: (at: IsoDateTime): string =>
    `Computed on ${formatDateTime(at)}.`,
  failedNext: 'Compute them from the reports.',
  toReports: 'Open reports',
  released: (by: PersonRef, at: IsoDateTime): string =>
    `Released by ${by.displayName} on ${formatDateTime(at)}. Reviewees and their managers can read the reports.`,
  withdrawn: (by: PersonRef, at: IsoDateTime): string =>
    `Not released. Release withdrawn by ${by.displayName} on ${formatDateTime(at)}.`,
  notReleased:
    'Not released. Reviewees and their managers cannot read the reports.',
  release: 'Release results',
  releaseQuestion: (name: string): string => `Release the results of ${name}?`,
  releaseBody: 'Reviewees and their managers will be able to read the reports.',
  notYet: 'Cancel',
  releaseFailed: 'The results could not be released.',
} as const;

// ─── The cycle list ─────────────────────────────────────────────────────────

export const LIST = {
  title: 'Cycles',
  lede: (total: number): string => counted(total, 'cycle', 'cycles'),
  create: 'Create cycle',
  caption: 'Cycles, newest first',
  filter: 'Filter cycles',
  submitted: 'submitted',
  noneFiltered: (state: string): string => `No ${state} cycles`,
  noneFilteredNext: 'Choose another state.',
  showAll: 'Show all cycles',
  columns: {
    name: 'Name',
    survey: 'Survey',
    status: 'Status',
    starts: 'Starts',
    ends: 'Ends',
    progress: 'Submitted',
    open: 'Open',
  },
  noAssignments: 'No assignments yet',
  loading: 'Loading cycles',
  empty: 'No cycles yet',
  failed: 'Cycles could not be loaded.',
} as const;

// ─── The frame of one cycle ─────────────────────────────────────────────────

export const FRAME = {
  sections: 'Cycle sections',
  loading: 'Loading the cycle',
  notFound: 'Cycle not found',
  notFoundNext: 'It may have been deleted.',
  backToCycles: 'Back to cycles',
  failed: 'The cycle could not be loaded.',
} as const;

// ─── The form ───────────────────────────────────────────────────────────────

export const FORM = {
  title: 'Create cycle',
  lede: 'Reviewers see the cycle once you activate it.',
  save: 'Save draft',
  back: 'Back to cycles',
  details: 'Details',
  setUpSteps: 'Set-up steps',
  steps: ['Details', 'Reviewees', 'Assignments', 'Activate'],
  combined: 'Combined',
  name: 'Name',
  description: 'Description',
  version: 'Survey version',
  chooseVersion: 'Choose a survey version',
  versionOption: (version: OfferedSurveyVersionSummary): string =>
    `${surveyOf(version)}, published ${formatDate(version.publishedAt)}`,
  starts: 'Start date',
  startsHint: 'For planning only. The cycle opens when you activate it.',
  ends: 'End date',
  endsHint: 'The due date reviewers see.',
  groups: 'Rater groups',
  groupsLegend: 'Who gives feedback',
  identified: "Shown with the reviewer's name",
  anonymous: 'Anonymous, shown only as a group',
  minimum: 'Minimum',
  minimumFewer: 'One fewer',
  minimumMore: 'One more',
  minimumHint: 'From 3 to 10. Applies to peers and direct reports.',
  rule: (minimum: number): string =>
    `Peers and direct reports are shown only as a group, once ${minimum} or more in the group respond. Self and manager are shown by name.`,
  ruleHeading: 'Anonymity',
  summary: (count: number): string =>
    `Fix ${counted(count, 'field', 'fields')}, then save again.`,
  problems: {
    nameMissing: 'Enter a name for the cycle.',
    nameTooLong: 'Enter a name of up to 500 characters.',
    descriptionTooLong: 'Enter a description of up to 2,000 characters.',
    versionMissing: 'Choose a survey version.',
    startMissing: 'Enter a start date.',
    endMissing: 'Enter an end date.',
    endNotAfterStart: 'Enter an end date after the start date.',
    noGroup: 'Choose at least one rater group.',
    minimum: 'Enter a whole number from 3 to 10.',
  },
  versionsLoading: 'Loading surveys',
  noVersion: 'No published survey',
  noVersionNext: 'Publish a survey before you create a cycle.',
  toSurveys: 'Go to surveys',
  versionsFailed: 'Surveys could not be loaded.',
  saveFailed: 'The cycle could not be saved.',
} as const;

// ─── The overview ───────────────────────────────────────────────────────────

/** Where the cycle stands, in one or two sentences built from what the server sent. */
export function overviewLede(cycle: CycleDetail): string {
  const due = formatDateOnly(cycle.endDate);
  switch (cycle.status) {
    case 'DRAFT':
      return 'Reviewers cannot see this cycle yet.';
    case 'ACTIVE': {
      const since = cycle.activatedAt
        ? `Active since ${formatDate(cycle.activatedAt)}.`
        : 'This cycle is active.';
      return cycle.isPastEndDate
        ? `${since} Was due ${due}.`
        : `${since} Due ${due}.`;
    }
    case 'CLOSED': {
      const closed = cycle.closedAt
        ? `Closed ${formatDate(cycle.closedAt)}.`
        : 'This cycle is closed.';
      if (resultsStanding(cycle) !== 'READY') {
        return `${closed} ${RESULTS_SENTENCE[resultsStanding(cycle)]}`;
      }
      return `${closed} ${cycle.resultsReleased ? 'Results are released.' : 'Results are ready, not released.'}`;
    }
    case 'ARCHIVED':
      return cycle.archivedAt
        ? `Archived ${formatDate(cycle.archivedAt)}. It can no longer be changed.`
        : 'This cycle is archived. It can no longer be changed.';
  }
}

const acted =
  (verb: string) =>
  (by: PersonRef, at: IsoDateTime): string =>
    `${verb} by ${by.displayName} on ${formatDateTime(at)}.`;

export const OVERVIEW = {
  setUp: 'Set-up',
  revieweesStep: 'Reviewees',
  assignmentsStep: 'Assignments',
  checkStep: 'Checks',
  lifecycle: 'Lifecycle',
  openReports: 'Open reports',
  belowMinimum: (count: number): string =>
    `${counted(count, 'reviewee', 'reviewees')} below the minimum`,
  reviewees: (count: number): string =>
    count === 0
      ? 'No reviewees yet'
      : `${counted(count, 'reviewee', 'reviewees')} chosen`,
  chooseReviewees: 'Go to reviewees',
  assignments: (count: number, withoutAny: number): string =>
    [
      count === 0
        ? 'No assignments yet'
        : counted(count, 'assignment', 'assignments'),
      withoutAny > 0
        ? `${counted(withoutAny, 'reviewee has', 'reviewees have')} none yet`
        : '',
    ]
      .filter(Boolean)
      .join(', '),
  seeAssignments: 'Go to assignments',
  details: 'Details',
  survey: 'Survey',
  description: 'Description',
  starts: 'Start date',
  ends: 'End date',
  groups: 'Rater groups',
  minimum: 'Minimum',
  minimumLine: (minimum: number): string =>
    `${minimum} responses per anonymous group`,
  noMinimum: 'No anonymous groups',
  history: 'History',
  created: acted('Created'),
  activated: acted('Activated'),
  closed: acted('Closed'),
  archived: acted('Archived'),
} as const;

// ─── Readiness and activation ─────────────────────────

export const READINESS = {
  heading: 'Readiness',
  checking: 'Checking the cycle.',
  ready: 'Ready to activate.',
  failed: 'The cycle could not be checked.',
  blockers: 'Blocking activation',
  noAssignments: 'No assignments yet.',
  toAssignments: 'Go to assignments',
  endDatePassed: (endDate: string): string =>
    `The end date, ${formatDateOnly(endDate)}, has passed. Change it to activate.`,
  removeInvalid: 'Remove it on the assignments page.',
  smallGroups: 'Groups below the minimum',
  smallGroupsNote:
    'These groups have fewer reviewers than the minimum, so their feedback can never be shown. Tick each one to activate anyway.',
  smallGroup: (finding: SmallGroupFinding): string =>
    `${finding.ratee.displayName}'s ${GROUP_COUNTED[finding.raterGroupType][1]}: ${finding.assignedCount} assigned, ${finding.minimum} needed`,
  appeared: 'New since you last checked.',
  tickAll: (count: number): string => `Tick all ${count} groups`,
  warnings: 'Before you activate',
  nobodyAsked: (name: string): string => `No reviewers for ${name}.`,
  beforeStart: (startDate: string): string =>
    `The planned start date is ${formatDateOnly(startDate)}. Activating opens the cycle to reviewers today.`,
  surveyArchived: 'The survey has since been archived. The cycle keeps its version.',
  versionWithdrawn:
    'This survey version is no longer offered. The cycle keeps it.',
} as const;

export const ACTIVATE = {
  action: 'Activate cycle',
  question: (name: string): string => `Activate ${name}?`,
  people: (reviewers: number, reviewees: number, assignments: number): string =>
    `${counted(reviewers, 'reviewer', 'reviewers')} will give feedback on ${counted(reviewees, 'reviewee', 'reviewees')}, in ${counted(assignments, 'assignment', 'assignments')}.`,
  locked:
    'The survey version, rater groups, minimum, reviewees and assignments are then fixed.',
  confirmed: (count: number): string =>
    `You confirmed ${counted(count, 'group', 'groups')} below the minimum.`,
  back: 'Keep it a draft',
  failed: 'The cycle could not be activated.',
  missing: {
    checking: 'Available once the cycle is checked.',
    unchecked: 'The cycle could not be checked, so it cannot be activated.',
    blocked: 'Fix what blocks activation first.',
    unconfirmed: (count: number): string =>
      `Tick ${count === 1 ? 'the group' : `each of the ${count} groups`} below the minimum, under Readiness.`,
  },
} as const;

// ─── Completion and closing ────────────────────────────────

export const COMPLETION = {
  heading: 'Completion',
  finalHeading: 'Final figures',
  total: 'Assignments',
  submitted: 'Submitted',
  inProgress: 'In progress',
  notStarted: 'Not started',
  rate: (percent: number): string => `${percent}% complete`,
  caption: 'Completion by rater group',
  group: 'Rater group',
  complete: 'Complete',
  all: 'All',
  noAssignments: 'No assignments',
  loading: 'Loading completion',
  failed: 'Completion figures could not be loaded.',
} as const;

export const CLOSE = {
  action: 'Close cycle',
  question: (name: string): string => `Close ${name}?`,
  unfinished: (count: number): string =>
    count === 0
      ? 'All assignments are submitted.'
      : `${counted(count, 'assignment is', 'assignments are')} unfinished and will not count.`,
  belowMinimum: (count: number): string =>
    `${counted(count, 'reviewee', 'reviewees')} would have a group not shown in their report.`,
  nothingSubmitted: 'No feedback is submitted, so every report will be empty.',
  final: 'No more feedback can be given. Closing cannot be undone.',
  back: 'Keep it active',
  failed: 'The cycle could not be closed.',
  figuresFailed:
    'Completion figures could not be loaded, so nothing was closed.',
} as const;

// ─── Reviewees ──────────────────────────────────────────────────────────────

export const RATEES = {
  title: 'Reviewees',
  add: 'Add reviewees',
  readOnly: 'Reviewees can be changed only in a draft.',
  searchLabel: 'Search reviewees',
  withheldHere: (count: number): string =>
    `${counted(count, 'reviewee', 'reviewees')} below the minimum`,
  noMatch: (search: string): string => `No reviewees match “${search}”`,
  noMatchNext: 'Check the spelling.',
  clear: 'Clear the search',
  clearFilters: 'Clear the filters',
  division: 'Division',
  anyDivision: 'All Divisions',
  retired: (label: string): string => `${label}, retired`,
  noneInDivision: 'No reviewees in this Division',
  noneInDivisionNext: 'Choose another Division, or all of them.',
  panel: 'Reviewee',
  keyOk: 'Reviewers assigned',
  keyUnder: (minimum: number): string => `Under ${minimum}: not shown`,
  keyNone: 'Nobody assigned',
  caption: 'Reviewees and their reviewers, by rater group',
  reviewee: 'Reviewee',
  manager: 'Reports to',
  noManager: 'Nobody',
  assignments: 'Assignments',
  nobody: 'Nobody',
  needed: (assigned: number, minimum: number): string =>
    `${assigned} of ${minimum} needed`,
  empty: 'No reviewees yet',
  emptyNext: 'Choose who is reviewed.',
  loading: 'Loading reviewees',
  failed: 'Reviewees could not be loaded.',
  added: ({ addedCount, alreadyOnListCount }: AddCycleRateesResult): string =>
    alreadyOnListCount === 0
      ? `${counted(addedCount, 'reviewee', 'reviewees')} added.`
      : `${addedCount} added. ${alreadyOnListCount} already on the list.`,
  question: 'Add reviewees',
  search: 'Search people by name or username',
  nobodyChosen: 'Choose at least one person.',
  notNow: 'Cancel',
  addFailed: 'The reviewees could not be added.',
  takenOut: 'They are removed from your selection. Add the rest again.',
} as const;

// ─── Assignments ────────────────────────────────────────────────────────────

const groupParts = (
  groups: readonly {
    readonly raterGroupType: RaterGroupType;
    readonly count: number;
  }[],
): string =>
  groups
    .filter(({ count }) => count > 0)
    .map(({ raterGroupType, count }) =>
      counted(count, ...GROUP_COUNTED[raterGroupType]),
    )
    .join(', ');

export const ASSIGNMENTS = {
  title: 'Assignments',
  generate: 'Generate assignments',
  add: 'Add assignment',
  readOnly: 'Assignments can be changed only in a draft.',
  noReviewees: 'Choose reviewees first.',
  toReviewees: 'Go to reviewees',
  caption: 'Assignments, by reviewee',
  reviewee: 'Reviewee',
  reviewer: 'Reviewer',
  group: 'Rater group',
  status: 'Status',
  remove: 'Remove',
  pair,
  session: 'Part of a review session',
  empty: 'No assignments yet',
  searchLabel: 'Search by name',
  filters: 'Filter assignments',
  byGroup: 'Rater group',
  byStatus: 'Status',
  all: 'All',
  noMatch: 'No assignments match',
  noMatchNext: 'Change the search or the filters.',
  clear: 'Clear the filters',
  emptyNext: 'Generate them from the reviewees and the reporting line, then add peers.',
  loading: 'Loading assignments',
  failed: 'Assignments could not be loaded.',
  generateFailed: 'Assignments could not be generated.',
  added: (assignment: CycleAssignmentSummary): string =>
    `Assignment added: ${pair(assignment)}, ${RATER_GROUP_WORD[assignment.raterGroupType]}.`,
  removed: (assignment: CycleAssignmentSummary): string =>
    `Assignment removed: ${pair(assignment)}.`,
  removeQuestion: 'Remove this assignment?',
  removeBody: (assignment: CycleAssignmentSummary): string =>
    `${pair(assignment)} will be removed from this cycle.`,
  removeConfirm: 'Remove assignment',
  keep: 'Keep it',
  removeFailed: 'The assignment could not be removed.',
  alreadyRemoved: 'This assignment was already removed.',
  question: 'Add assignment',
  chooseReviewee: 'Choose a reviewee',
  revieweeMissing: 'Choose a reviewee.',
  reviewerMissing: 'Choose a reviewer.',
  searchReviewer: 'Reviewer, search by name or username',
  revieweesLoading: 'Loading reviewees',
  revieweesFailed: 'Reviewees could not be loaded.',
  notNow: 'Cancel',
  addFailed: 'The assignment could not be added.',
} as const;

export const GENERATION = {
  added: (
    groups: readonly {
      readonly raterGroupType: RaterGroupType;
      readonly count: number;
    }[],
  ): string => {
    const total = groups.reduce((sum, { count }) => sum + count, 0);
    return `${counted(total, 'assignment', 'assignments')} added: ${groupParts(groups)}.`;
  },
  removed: (
    groups: readonly {
      readonly raterGroupType: RaterGroupType;
      readonly count: number;
    }[],
  ): string => {
    const total = groups.reduce((sum, { count }) => sum + count, 0);
    return `${counted(total, 'assignment', 'assignments')} removed: ${groupParts(groups)}.`;
  },
  nothing:
    'Nothing added or removed. The assignments already match the reviewees and the reporting line.',
  withoutManager: (count: number): string =>
    `${counted(count, 'reviewee has', 'reviewees have')} no manager recorded, so no manager assignment was made.`,
  invalid: (count: number): string =>
    `${counted(count, 'assignment no longer meets', 'assignments no longer meet')} the rules. Remove ${count === 1 ? 'it' : 'them'} to activate.`,
} as const;
