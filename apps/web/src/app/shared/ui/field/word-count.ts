/** The number of words in a comment: runs of characters between spaces and line breaks. */
export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** The count as it is shown beneath a text area. */
export function wordCountText(text: string): string {
  const count = countWords(text);
  if (count === 0) return 'Nothing written yet';
  return count === 1 ? '1 word' : `${count} words`;
}
