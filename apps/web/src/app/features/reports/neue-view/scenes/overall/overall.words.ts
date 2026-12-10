/** The words of the overall picture. Each is a line of its own, with no full stop. */
export const OVERALL_WORDS = {
  title: 'The overall picture',
  others: 'How others rated',
  self: 'Own rating',
  noSelf: 'No own rating',
  sections: 'By section',
  section: 'Section',
  figure: 'Others',
  otherScale: 'On another scale',
  open: (name: string): string => `Open ${name}`,
  legendOthers: 'Others',
} as const;
