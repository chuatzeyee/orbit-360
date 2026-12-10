/**
 * The words the renderers of a design say themselves. Everything else on a page is
 * the design's or the report's. Each is a line of its own, with no full stop.
 */
export const DESIGN_WORDS = {
  notShown: 'Not shown',
  noRating: 'No rating',
  noResponse: 'No response',
  noComment: 'No comment',
  response: 'response',
  responses: 'responses',
  group: 'Group',
  responsesHeader: 'Responses',
  commentsHeader: 'Comments',
  whoResponded: 'Who responded',
  item: 'Item',
  open: (name: string): string => `Open ${name}`,
  from: (name: string): string => `From ${name}`,
  fewerThan: (minimum: string): string => `Fewer than ${minimum} responded`,
  noScale: 'This questionnaire has no rating scale',
  pages: 'Pages of the report',
  document: (name: string): string => `The report of ${name}, page by page`,
  pageOf: (page: number, of: number): string => `Page ${page} of ${of}`,
} as const;
