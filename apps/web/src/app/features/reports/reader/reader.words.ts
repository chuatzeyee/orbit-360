// The words of the readers' pages: My reports, Team reports and a report read from
// either. No sentence here carries a figure, a completion or
// a rater group, because neither list may.

/** Which of the two lists a page shows, and from which a report was opened. */
export type ReaderView = 'mine' | 'team';

export const MY_REPORTS = 'My reports';
export const TEAM_REPORTS = 'Team reports';

export const READER_WORDS = {
  mine: {
    title: MY_REPORTS,
    loading: 'Loading your reports',
    emptyHeading: 'No reports yet',
  },
  team: {
    title: TEAM_REPORTS,
    loading: 'Loading your team’s reports',
    emptyHeading: 'No team reports yet',
  },
} as const;

/** A report the reader may not read, said with who can. */
export const NOT_YOURS = {
  title: 'This report is not available to you.',
  next: 'Only the person it is about, their manager and the administrators can read it.',
  tryAgain: false,
  toCycleReports: false,
} as const;

export const OPEN_REPORT = 'Open report';
export const RELEASED = 'Released';

/** "Closed 26 Jun 2026", from a date already formatted. */
export const closedOn = (date: string): string => `Closed ${date}`;

/** "3 people", for a cycle of a team list. */
export const peopleCount = (count: number): string =>
  `${count} ${count === 1 ? 'person' : 'people'}`;
