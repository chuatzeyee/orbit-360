// The ring coming apart into the strip as the page is scrolled: each tick flies between
// its rest on the ring and the bar of its page in the strip, the same two places the
// reel flies it between, with the scroll as its clock. Pure arithmetic here; the page's
// motion builds the animations from it and sets their time.
import type { Bar } from '../../reports/neue-view/engine/engine.contract';
import {
  type RingBox,
  atBar,
  atRest,
} from '../../reports/neue-view/takeover/ring';

/** The length of one tick's flight and the wait between two ticks, in the units of the scrub's own clock. */
export const FLIGHT = { each: 640, gap: 28 } as const;

/** The share of a tick's flight at which it is over its place in the strip, still a tick. */
export const LIES_DOWN_AT = 0.7;
/** How faint a tick is while it crosses the page. */
export const FAINT = 0.2;
/** The width a tick is drawn at. */
const TICK = 2;

/** The whole of the scrub's clock for a ring of this many ticks. */
export const scrubLength = (ticks: number): number =>
  FLIGHT.each + Math.max(0, ticks - 1) * FLIGHT.gap;

/**
 * The scroll over which the ring comes apart. It starts once the ring's
 * middle is in the upper part of the window (at once, with a short wait,
 * where it already is) and ends before the ring would leave by the top.
 */
export function scrubRange(
  ringMiddle: number,
  windowHeight: number,
): { readonly from: number; readonly to: number } {
  const from = Math.max(windowHeight * 0.04, ringMiddle - windowHeight * 0.6);
  const to = Math.max(from + 200, ringMiddle - windowHeight * 0.14);
  return { from, to };
}

/** How far the scrub has gone, 0 to 1, at a scroll. */
export function scrubShare(
  scroll: number,
  range: { readonly from: number; readonly to: number },
): number {
  return Math.min(1, Math.max(0, (scroll - range.from) / (range.to - range.from)));
}

/**
 * The two ends of each tick's flight. `box` is the ring as it lies with the
 * page at its top; the bars are fixed in the window, so by the end of the
 * scrub the ring has moved up by `scrolled` and each bar stands that much
 * lower beside it.
 */
export function flights(
  box: RingBox,
  bars: readonly Bar[],
  scrolled: number,
): readonly { readonly el: HTMLElement; readonly frames: Keyframe[] }[] {
  const landed: RingBox = { ...box, cy: box.cy - scrolled };
  return box.ticks.flatMap((tick, i) => {
    const bar = bars[i];
    return bar
      ? [
          {
            el: tick.el,
            // It flies as the tick it is, and lies down as a bar only once it is over its place.
            // Its place in the strip is only under the top of the window once the scroll is done: until
            // then it lies across the page's words, so from soon after it leaves the ring it is faint,
            // about as faint as the strip's own bar that takes its place at the end.
            frames: [
              { transform: atRest(tick.degrees, box.radius), opacity: 1 },
              { opacity: FAINT, offset: 0.16 },
              {
                transform: atBar({ ...bar, width: TICK }, landed),
                offset: LIES_DOWN_AT,
              },
              { transform: atBar(bar, landed), opacity: FAINT },
            ],
          },
        ]
      : [];
  });
}

/** How many ticks of the strip the reader has passed, at a share of the page read. */
export function ticksRead(share: number, ticks: number): number {
  return Math.min(ticks, Math.max(0, Math.ceil(share * ticks)));
}
