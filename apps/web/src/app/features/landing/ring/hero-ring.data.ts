// The ring of the front door: one tick for each page of the example report, grouped by
// chapter, as the reel's own ring is. The chapters are written here so that the hero
// waits for nothing; hero-ring.data.spec.ts holds them equal to the deck the report
// engine gives for the example.
import {
  type RingTick,
  ringAngles,
} from '../../reports/design-view/kit/ring-angles';

/** The chapters of the example report's deck: the page each starts at and the page after its last. */
export const EXAMPLE_CHAPTERS: readonly {
  readonly start: number;
  readonly end: number;
}[] = [
  { start: 0, end: 2 },
  { start: 2, end: 3 },
  { start: 3, end: 8 },
  { start: 8, end: 9 },
  { start: 9, end: 11 },
  { start: 11, end: 12 },
];

/** The gap between two chapters on the front door's ring, wider than the reel's so that the chapters read at a glance. */
const CHAPTER_GAP = 14;

/** Where each tick of the ring stands. */
export const RING_TICKS: readonly RingTick[] = ringAngles(
  EXAMPLE_CHAPTERS,
  CHAPTER_GAP,
);

/** The ticks of the strip, chapter by chapter. */
export const STRIP_CHAPTERS: readonly (readonly number[])[] =
  EXAMPLE_CHAPTERS.map(({ start, end }) =>
    Array.from({ length: end - start }, (_, at) => start + at),
  );
