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
    lede: 'Your released reports, newest first.',
    loading: 'Loading your reports',
    emptyHeading: 'No reports yet',
    emptyDetail: 'Your report appears here once your administrators release the results.',
  },
  team: {
    title: TEAM_REPORTS,
    lede: 'Released reports of people who report to you, newest first.',
    loading: 'Loading your team’s reports',
    emptyHeading: 'No team reports yet',
    emptyDetail: 'Reports of people who report to you appear here once your administrators release the results.',
  },
} as const;

/** The anonymity rule, as both lists state it beside their rows. */
export const ANONYMITY_RULE = {
  heading: 'How anonymity works',
  text: 'Feedback from peers and direct reports is shown only as a group, and only when enough of them respond. A manager’s feedback is shown with their name.',
};

/** Who may read a report, as the list says it. */
export const WHO_READS = {
  mine: 'Only you, your manager and your administrators can read these reports.',
  team: 'Only the person, their manager and the administrators can read each report.',
};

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
