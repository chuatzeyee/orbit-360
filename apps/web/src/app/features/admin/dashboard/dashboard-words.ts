// Every word the administrators' home says, in the words of the rules and of the accepted design. The interface says reviewer and
// reviewee; only code says otherwise. Each function is given plain figures and names,
// all of them read from the server: nothing here counts, rounds or looks at a clock.

import { counted, countWord, outOf } from '../users/stand-ins';

/** The page's name: its title, and what stands while it loads. */
export const DASHBOARD = 'Dashboard';
export const LOADING = 'Loading dashboard';

// ─── The headline: the closed set of the rule ────────────────────────────────

export const HEADLINE = {
  allIn: (total: number): string =>
    total === 1 ? 'The one response is in.' : `All ${total} responses are in.`,
  daysLeft: (days: number, submitted: number, total: number): string =>
    `${countWord(days)} days left, and ${outOf(submitted, total)} responses are in.`,
  oneDayLeft: (submitted: number, total: number): string =>
    `One day left, and ${outOf(submitted, total)} responses are in.`,
  lastDay: (submitted: number, total: number): string =>
    `Today is the last day, and ${outOf(submitted, total)} responses are in.`,
  endPassed: (submitted: number, total: number): string =>
    `The end date has passed, and ${outOf(submitted, total)} responses are in.`,
  draft: (cycle: string): string => `No cycle is active. ${cycle} is a draft.`,
  /** A draft chosen by the address while another cycle is active: "no cycle is active" would be untrue. */
  draftBesideActive: (cycle: string): string => `${cycle} is a draft.`,
  closed: (
    cycle: string,
    closedOn: string,
    submitted: number,
    total: number,
  ): string =>
    `${cycle} closed on ${closedOn} with ${outOf(submitted, total)} responses.`,
  noneActive: 'No cycle is active.',
  noneEver: 'No cycles yet.',
} as const;

// ─── The situation: the first row of an active cycle ──────────────

export const STATUS_LINE = {
  day: (day: number, length: number): string =>
    `Active, day ${day} of ${length}`,
  startsOn: (date: string): string => `Active, starts on ${date}`,
  ended: (daysAgo: number): string =>
    `Active, ended ${counted(daysAgo, 'day', 'days')} ago`,
} as const;

/** How responses stand against the calendar, said with both figures. */
export const PACE = {
  KEEPING_PACE: 'Keeping pace',
  A_LITTLE_BEHIND: 'A little behind',
  WELL_BEHIND: 'Well behind',
} as const;

export const SITUATION = {
  /** The pace meter in words, for a reader who cannot see it. */
  meter: (
    submitted: number,
    total: number,
    percentIn: number,
    percentGone: number,
  ): string =>
    `${submitted} of ${total} responses in, ${percentIn}%. ${percentGone}% of the time gone.`,
} as const;

// ─── Chasing: who owes feedback, and writing to them ──────────────

export const CHASE = {
  heading: (owing: number): string =>
    `${counted(owing, 'person still owes', 'people still owe')} feedback`,
  nobody: 'Nobody owes feedback',
  nobodyWhoCanSignIn: 'Nobody who can sign in owes feedback',
  copy: (addresses: number): string =>
    `Copy ${counted(addresses, 'e-mail address', 'e-mail addresses')}`,
  copied: (addresses: number): string =>
    addresses === 1
      ? '1 e-mail address copied. Paste it into Bcc.'
      : `${addresses} e-mail addresses copied. Paste them into Bcc.`,
  notCopied: {
    title: 'The addresses could not be copied.',
    next: 'Copy them from the field below, then paste them into Bcc.',
  },
  byHand: 'E-mail addresses',
  /** The contract counts these responses, not the people who owe them, so no person is counted here. */
  deactivated: (responses: number): string =>
    responses === 1
      ? '1 outstanding response cannot be submitted. Its reviewer is deactivated.'
      : `${responses} outstanding responses cannot be submitted. Their reviewers are deactivated.`,
} as const;

// ─── By rater group, and the reviewer split ─────────────────────────────────

export const BY_GROUP = {
  heading: 'Outstanding by rater group',
  columns: {
    group: 'Rater group',
    submitted: 'Submitted',
    inProgress: 'In progress',
    notStarted: 'Not started',
    outstanding: 'Outstanding',
    complete: 'Complete',
  },
  all: 'All responses',
  key: {
    submitted: 'Submitted',
    inProgress: 'In progress',
    notStarted: 'Not started',
  },
  /** One bar in words: the share submitted and the share saved. */
  bar: (
    group: string,
    submitted: number,
    inProgress: number,
    total: number,
  ): string =>
    `${group}: ${submitted} of ${total} submitted, ${inProgress} in progress.`,
} as const;

export const REVIEWERS = {
  heading: (reviewers: number): string =>
    counted(reviewers, 'reviewer', 'reviewers'),
  note: 'Finished means every form submitted.',
  split: (
    reviewers: number,
    finished: number,
    partWay: number,
    notStarted: number,
  ): string =>
    `${counted(reviewers, 'reviewer', 'reviewers')}: ${finished} finished, ${partWay} part-way, ${notStarted} not started`,
} as const;

// ─── Not started: the people to write to first ──────────────────────────────

export const NOT_STARTED = {
  heading: 'Not started',
  note: (notStarted: number, reviewers: number): string =>
    `${notStarted} of ${counted(reviewers, 'reviewer has', 'reviewers have')} not started.`,
  caption: 'Reviewers who have not started',
  columns: {
    name: 'Name',
    division: 'Division',
    manager: 'Manager',
    surveys: 'Assignments not started',
    write: 'E-mail',
  },
  email: 'E-mail',
  order: 'most assignments first',
  everyoneStarted: 'Everyone has started.',
  nobodyOwes: 'Nobody owes feedback.',
} as const;

// ─── The other views: draft, closed and none ────────────────────────────────

export const OTHER_VIEWS = {
  draftDates: (start: string, end: string): string =>
    `Planned for ${start} to ${end}. Reviewers can answer once it is activated.`,
  closedDates: (start: string, end: string): string =>
    `Ran from ${start} to ${end}.`,
  needsSurvey: 'Publish a survey before you create a cycle.',
  /** The cycle the address named is archived; another, or none, is shown in its place. */
  archived: (cycle: string, another: boolean): string =>
    another
      ? `${cycle} is archived. Showing this cycle instead.`
      : `${cycle} is archived.`,
} as const;

/** A count of cycles in one state, as a small chip: "2 active". */
export interface CycleCountChip {
  readonly status: 'DRAFT' | 'ACTIVE' | 'CLOSED' | 'ARCHIVED';
  readonly label: string;
}

/** How many cycles are in each state: a chip for each state that has any. */
export function cycleCounts(
  draft: number,
  active: number,
  closed: number,
  archived: number,
): readonly CycleCountChip[] {
  const all: readonly (readonly [CycleCountChip['status'], number, string])[] =
    [
      ['ACTIVE', active, 'active'],
      ['DRAFT', draft, draft === 1 ? 'draft' : 'drafts'],
      ['CLOSED', closed, 'closed'],
      ['ARCHIVED', archived, 'archived'],
    ];
  return all
    .filter(([, count]) => count > 0)
    .map(([status, count, word]) => ({ status, label: `${count} ${word}` }));
}

export const SWITCH_CYCLE = {
  control: 'Switch cycle',
  shown: 'shown now',
  allCycles: 'All cycles',
} as const;

// ─── Next actions: each leads to the page that performs it ──────────────────

export const NEXT_ACTION = {
  seeAllOwing: (owing: number): string =>
    `See all ${counted(owing, 'person', 'people')}`,
  changeEndDate: 'Change end date',
  close: 'Close cycle',
  continueDraft: 'Continue setting up',
  readReports: 'Read reports',
  exportResults: 'Export reports',
  createCycle: 'Create cycle',
  surveys: 'Go to surveys',
  heading: 'Actions',
} as const;

// ─── The states of the page ─────────────────────────────────────────────────

export const STATES = {
  failed: 'The dashboard could not be loaded.',
  tryAgain: 'Try again',
  notFound: 'Cycle not found',
  notFoundNext: 'Check the address.',
  toDashboard: 'Go to dashboard',
} as const;

// ─── The hero: a greeting, then the state of the cycle in view ──────────────

export const HERO = {
  morning: 'Good morning',
  afternoon: 'Good afternoon',
  evening: 'Good evening',
  /** Where the hour of the reading is unknown. */
  plain: 'Hello',
  ringCaption: 'responses in',
  /** The ring of a closed cycle: a count, not a result. */
  closedCaption: (total: number): string => `of ${total} in`,
  openCycle: 'Open cycle',
  released: 'Results released',
  notReleased: 'Results not released',
} as const;

// ─── The key figures of an active cycle ─────────────────────────────────────

export const FIGURES = {
  label: 'Key figures',
  submitted: 'Submitted',
  submittedFoot: (inProgress: number, notStarted: number): string =>
    `${inProgress} in progress, ${notStarted} not started`,
  atRisk: 'Below the minimum',
  atRiskUnit: (count: number): string =>
    count === 1 ? 'reviewee' : 'reviewees',
  atRiskFoot: (minimum: number | null): string =>
    minimum === null
      ? 'No anonymous groups'
      : `Peers or direct reports under ${minimum}`,
  days: 'Time left',
  // The label already says "Time left": the unit is the days alone.
  daysUnit: (days: number): string => (days === 1 ? 'day' : 'days'),
  daysPastUnit: (days: number): string =>
    days === 1 ? 'day past the end' : 'days past the end',
  daysFoot: (day: number, length: number, end: string): string =>
    `Day ${day} of ${length}, ends ${end}`,
  daysFootBefore: (start: string): string => `Starts ${start}`,
  daysFootAfter: (end: string): string => `Ended ${end}, still active`,
} as const;

// ─── Cards of an active cycle ───────────────────────────────────────────────

/** The hero's pace gauge: two bars, responses in and time gone. */
export const GAUGE = {
  responses: 'Responses',
  time: 'Time',
} as const;

export const AT_RISK = {
  heading: 'Anonymity check',
  count: (reviewees: number): string =>
    counted(reviewees, 'reviewee at risk', 'reviewees at risk'),
  /** The number is the cycle's own minimum, in words. */
  sentence: (minimum: string): string =>
    `If the cycle closed today, these people would see nothing from one group, because fewer than ${minimum} people in it have submitted.`,
  atRisk: (group: string, submitted: number, assigned: number): string =>
    `${group}, ${outOf(submitted, assigned)} submitted`,
  tooFewAsked: (group: string, assigned: number): string =>
    `${group}: only ${assigned} ${assigned === 1 ? 'was' : 'were'} asked, so this group can never be shown.`,
  tooFewAble: (group: string, reachable: number): string =>
    `${group}: only ${reachable} can still respond, so this group can never be shown.`,
  shown: (shown: number, total: number): string =>
    `Showing ${shown} of ${total}`,
  none: 'Every peer and direct-report group has enough responses.',
  noGroups: 'This cycle has no anonymous groups.',
  reviewees: 'Open reviewees',
} as const;

// ─── Cycles at a glance, and quick actions ──────────────────────────────────

export const CYCLES = {
  heading: 'Cycles',
  counts: 'Cycles by state',
  create: 'Create cycle',
  shownAbove: 'Shown above',
  all: 'All cycles',
  progress: (submitted: number, total: number): string =>
    `${outOf(submitted, total)} in`,
} as const;

/** Ways to pages the dashboard does not otherwise lead to: solid cards, nothing repeated. */
export const QUICK = {
  label: 'Quick actions',
  items: [
    {
      icon: 'survey',
      tone: 'iris',
      title: 'New survey',
      sub: 'Sections, questions, scales',
      link: '/admin/surveys/new/details',
    },
    {
      icon: 'person-add',
      tone: 'orchid',
      title: 'Add person',
      sub: 'Account and reporting line',
      link: '/admin/users/new',
    },
  ],
} as const;

// ─── Getting started: no cycle to show ──────────────────────────────────────

/** How a step is drawn: done shows a tick; the step to take now stands out. No word is shown for it. */
export type StepState = 'done' | 'next' | 'waiting';

export const GET_STARTED = {
  heading: 'Set up your first cycle',
  headingAgain: 'Start a new cycle',
  steps: 'Steps to a first cycle',
  step: (n: number): string => `Step ${n}`,
  survey: {
    title: 'Write and publish a survey',
    detail: 'Sections, questions and a rating scale',
    action: 'Go to surveys',
  },
  cycle: {
    title: 'Create a cycle',
    detail: 'Choose the survey, dates and reviewees.',
    action: 'Create cycle',
  },
  open: {
    title: 'Activate it',
    detail: 'Reviewers can then answer.',
  },
  people: 'Reviewees and reviewers come from People.',
  toPeople: 'Go to People',
} as const;
