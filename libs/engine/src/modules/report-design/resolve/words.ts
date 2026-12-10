import type { RepeatOver } from '@orbit360/contract';

/**
 * The resolver's own words: what a merge field prints where its count is
 * withheld or absent, and what a repeating page is called where there is
 * nothing to repeat over. Label lines, with no full stop. None is a
 * design's to change, so a design cannot word a withheld result as
 * anything else.
 */
export const RESOLVE_WORDS = {
  notShown: 'Not shown',
  none: 'None',
  noResponse: 'No response',
  noComments: 'No comment can be shown in this report',
  noScale: 'This questionnaire has no rating scale',
  others: 'Others',
  whoResponded: 'Responses by group',
  /** The one statement of a design that would draw more than a report may hold. */
  tooLarge:
    'This report design draws more than a report may hold, so it is not drawn. Whoever looks after report templates can make it shorter.',
  /** What `{SUBJECT}` reads on the one page that says there is nothing to repeat over. */
  noSubject: {
    SECTION: 'Sections',
    QUESTION_WITH_COMMENTS: 'Comments',
    RATER_GROUP: 'Rater groups',
  } satisfies Record<RepeatOver, string>,
  ring: (pages: number, chapters: number): string =>
    `The ${pages} ${pages === 1 ? 'page' : 'pages'} of this report, in ${chapters} ${chapters === 1 ? 'chapter' : 'chapters'}`,
  pageOf: (page: number, pages: number): string => `${page} of ${pages}`,
} as const;
