// The words the Instrument composition of the dashboard adds to the page's own
// (dashboard-words.ts), which it reuses wherever a word already exists. Every figure is the server's, shown as sent.

import { counted, outOf } from '../users/stand-ins';

/** The strip under the title: where the cycle stands in the calendar. */
export const META = {
  closes: (date: string, daysLeft: number): string =>
    `Closes ${date}, ${counted(daysLeft, 'day', 'days')} left`,
  closesToday: (date: string): string => `Closes ${date}, today`,
  ended: (date: string): string => `Ended ${date}`,
  plannedFor: (start: string, end: string): string =>
    `Planned for ${start} to ${end}`,
  closedOn: (date: string): string => `Closed on ${date}`,
  responses: (submitted: number, total: number): string =>
    `${outOf(submitted, total)} responses`,
} as const;

export const HEAD_ACTION = {
  openCycle: 'Open the cycle',
} as const;

/** The "Forms submitted" panel: the figures of the cycle in all. */
export const FORMS = {
  heading: 'Forms submitted',
  sub: (submitted: number, total: number, percent: number | null): string =>
    percent === null
      ? `${outOf(submitted, total)} forms in`
      : `${outOf(submitted, total)} forms in, ${percent}%`,
  /** The tick strip in words: one tick per form. */
  strip: (submitted: number, total: number, inProgress: number): string =>
    `${outOf(submitted, total)} forms in, ${inProgress} saved and not yet in`,
  formsIn: 'Forms in',
  of: (total: number): string => `of ${total}`,
  pace: 'Pace',
  noRate: 'No forms yet',
  percentIn: 'in',
  /** "69% of the time gone, a little behind": the two figures the pace compares. */
  paceFoot: (timeGone: number, pace: string | null): string =>
    pace === null
      ? `${timeGone}% of the time gone`
      : `${timeGone}% of the time gone, ${pace.toLowerCase()}`,
} as const;

/** The "By rater group" panel: the dial and its legend. */
export const GROUPS = {
  heading: 'By rater group',
  sub: 'One tick per form, filled when in',
  formsIn: 'forms in',
  /** The dial in words, for a reader who cannot see it. */
  dial: (submitted: number, total: number, percent: number | null): string =>
    percent === null
      ? `${outOf(submitted, total)} forms in, by rater group`
      : `${outOf(submitted, total)} forms in, ${percent}%, by rater group`,
  legend: (group: string, submitted: number, total: number): string =>
    `${group}: ${outOf(submitted, total)} forms in`,
  note: (minimum: number): string =>
    `Peers and direct reports are shown only as a group of ${minimum} or more.`,
} as const;

/** The "Needs you" panel: the next actions, most urgent first. */
export const NEEDS_YOU = {
  heading: 'Needs you',
  sub: 'Most urgent first',
  nothing: 'Nothing needs you now.',
} as const;

/** The "Anonymity check" panel: what the shared words do not already say. */
export const ANONYMITY = {
  sub: (minimum: number): string =>
    `Reviewees with a group under the minimum of ${minimum}`,
  seeAll: (total: number): string => `See all ${total}`,
  review: (total: number): string =>
    `Review assignments for ${total === 1 ? 'this reviewee' : `these ${total}`}`,
  /** One group's ticks in words: how many are in against the minimum. */
  strip: (group: string, submitted: number, minimum: number): string =>
    `${group}, ${outOf(submitted, minimum)} needed`,
} as const;

/** The cycles panel: a plain table. */
export const CYCLE_ROWS = {
  columns: {
    cycle: 'Cycle',
    state: 'State',
    dates: 'Dates',
    forms: 'Forms',
    progress: 'Progress',
  },
  shownAbove: 'shown above',
  /** "1 active, 2 drafts": the counts by state on one line. */
  counts: (labels: readonly string[]): string => labels.join(', '),
  progress: (submitted: number, total: number): string =>
    `${outOf(submitted, total)} forms in`,
} as const;

/** The other views, where the head alone cannot say enough. */
export const OTHER = {
  draft: 'Draft',
  closed: 'Closed',
} as const;
