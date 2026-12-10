// The ring of a design's pages: one tick for each page, grouped by chapter, the same
// ticks as the strip of the stage. Here is where each tick stands. Pure.

/** A tick of the ring: its page, its chapter, and where it stands, in degrees from the top. */
export interface RingTick {
  readonly index: number;
  readonly chapter: number;
  readonly degrees: number;
}

/** One tick for each page, evenly inside a chapter, a gap between two chapters; an angle past the bottom is written as a negative one. */
export function ringAngles(
  chapters: readonly { readonly start: number; readonly end: number }[],
  gapDegrees = 5,
): readonly RingTick[] {
  const pages = chapters.reduce((most, { end }) => Math.max(most, end), 0);
  const step = (360 - gapDegrees * chapters.length) / pages;
  return chapters.flatMap(({ start, end }, chapter) => {
    // Where the chapter begins: half a gap, then every chapter before it with its gap.
    const from = gapDegrees / 2 + step * start + gapDegrees * chapter;
    return Array.from({ length: end - start }, (_, at): RingTick => {
      const degrees = from + step * (at + 0.5);
      return {
        index: start + at,
        chapter,
        degrees: Number((degrees > 180 ? degrees - 360 : degrees).toFixed(2)),
      };
    });
  });
}
