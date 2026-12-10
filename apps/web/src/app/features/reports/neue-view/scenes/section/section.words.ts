/** The words of a section's page. Each is a line of its own, with no full stop. */
export const SECTION_WORDS = {
  others: 'Others',
  self: 'Own rating',
  noRating: 'No rating',
  noSelf: 'No own rating',
  questions: (count: number): string =>
    count === 1 ? '1 question' : `${count} questions`,
  figure: 'Others, across this section',
  question: 'Question',
  group: 'Group',
  result: 'Result',
  chosen: 'Times chosen',
  empty: 'This section has no question to show',
} as const;
