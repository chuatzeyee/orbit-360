/** The words of the closing page. Each is a line of its own, with no full stop. */
export const CLOSING_WORDS = {
  title: 'That is the whole report',
  what: 'What to do with it',
  steps: [
    'Note what surprised you, and what did not',
    'Choose one strength to lean on and one habit to work at',
    'Set a date to look at this again, and see what has moved',
  ],
  about: 'The report of',
  ring: (pages: number, chapters: number): string =>
    `The ${pages} pages of this report, in ${chapters} chapters`,
} as const;
