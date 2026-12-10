// The ring of the splash and of the last page: one tick for each page of the deck,
// grouped by chapter, the same ticks as the strip. Here is where each tick stands and the
// two places a tick flies between: its rest on the ring, and the bar of its page in the strip.
import type { Bar } from '../engine/engine.contract';

/** A tick of the ring: its page, its chapter, and where it stands, in degrees from the top. */
export interface RingTick {
  readonly index: number;
  readonly chapter: number;
  readonly degrees: number;
}

/** A ring as it is laid out: its centre in the viewport, how far out its ticks stand, and how long they are. */
export interface RingBox {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly length: number;
  readonly ticks: readonly (RingTick & { readonly el: HTMLElement })[];
}

/** The share of the ring's width at which its ticks stand: the sheets set them out by 45 of its 100 units. */
const REACH = 0.45;
/** A tick is drawn 2 px wide, so a bar of the strip is half its width in ticks. */
const TICK_WIDTH = 2;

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

/** Reads a ring's layout: its box, and each tick with the angle and the page its template wrote. */
export function measureRing(ring: HTMLElement): RingBox {
  const box = ring.getBoundingClientRect();
  const ticks = Array.from(ring.querySelectorAll<HTMLElement>('.nv-ring__t'));
  return {
    cx: box.left + box.width / 2,
    cy: box.top + box.height / 2,
    radius: ring.clientWidth * REACH,
    length: ticks[0]?.offsetHeight ?? 0,
    ticks: ticks.map((el) => ({
      el,
      index: Number(el.dataset['i'] ?? 0),
      chapter: Number(el.dataset['g'] ?? 0),
      degrees: parseFloat(el.style.getPropertyValue('--nv-a')) || 0,
    })),
  };
}

/** A tick at its place on the ring, written in the same functions as its place in the strip, so that the two blend. */
export function atRest(degrees: number, radius: number): string {
  return `translate(0px, 0px) rotate(${degrees}deg) translateY(${-radius}px) scale(1, 1)`;
}

/** A tick lying as the bar of its page in the strip. */
export function atBar(bar: Bar, box: RingBox): string {
  return `translate(${bar.cx - box.cx}px, ${bar.cy - box.cy}px) rotate(0deg) translateY(0px) scale(${bar.width / TICK_WIDTH}, ${bar.height / box.length})`;
}
