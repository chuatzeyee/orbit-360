/** The words of the page that says how to read the report. Each is a line of its own, with no full stop. */
export const HOW_WORDS = {
  title: 'How to read this',
  who: 'Who answered',
  group: 'Group',
  responses: 'Responses',
  anonymity: 'How anonymity works',
  scale: 'The scale',
  noResponse: 'No response',
  fewerThan: (minimum: string): string => `Fewer than ${minimum} responded`,
  noScale: 'This questionnaire has no rating scale',
} as const;
