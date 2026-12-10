import type { ResolvedChapter } from '@orbit360/contract';

/**
 * The chapters of a resolved design: neighbouring pages with the same
 * chapter text are one chapter, in order. A page with no text is a chapter
 * of its own kind, with no name, as the closing page of the reel is.
 */
export function chaptersOf(names: readonly string[]): {
  readonly chapters: readonly ResolvedChapter[];
  /** For each page, the index of its chapter. */
  readonly of: readonly number[];
} {
  const chapters: ResolvedChapter[] = [];
  const of = names.map((name, index) => {
    const last = chapters[chapters.length - 1];
    if (last !== undefined && last.name === name && index > 0) {
      chapters[chapters.length - 1] = { ...last, end: index + 1 };
    } else {
      chapters.push({ name, start: index, end: index + 1 });
    }
    return chapters.length - 1;
  });
  return { chapters, of };
}
