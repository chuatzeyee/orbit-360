/** The words of a page of comments. Each is a line of its own, with no full stop. */
export const COMMENTS_WORDS = {
  noneTitle: 'Comments',
  none: 'No comment can be shown in this report',
  noneHere: 'No comment can be shown for this question',
  from: (name: string): string => `From ${name}`,
} as const;
