// The geometry of the tick dial, ported from the design's sketch:
// one tick per form around a circle, the ticks of each group
// together, a gap of four degrees between groups, the first group starting at the top.
// Pure functions of the inputs, so the component only draws what they return.
import { TickTone } from './tick-tone';

/** One group of forms on the dial: how many there are and how many are in. */
export interface DialGroup {
  readonly n: number;
  readonly done: number;
  readonly tone: TickTone;
}

/** One tick, as a line from the inside to the outside of the dial's band. */
export interface DialTick {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly tone: TickTone;
  readonly on: boolean;
}

/** The frame the ticks and the needle are laid out in. */
export interface DialFrame {
  /** The centre, which is also the radius of the whole. */
  readonly centre: number;
  /** The outer radius of the band of ticks. */
  readonly outer: number;
  /** How long a tick is. */
  readonly tickLength: number;
  /** The radius of the hairline ring inside the band. */
  readonly ring: number;
}

/** The angle between one group's last tick and the next group's first, in degrees. */
export const GROUP_GAP_DEGREES = 4;

/**
 * The most ticks a dial draws. Above this the 2-pixel ticks of a 240-pixel dial touch
 * and merge into a band, so larger counts are scaled down in proportion; the figure at
 * the centre keeps the true counts.
 */
export const MOST_DIAL_TICKS = 120;

const BAND_INSET = 10;
const LONG_TICK = 14;
const SHORT_TICK = 9;
const LONG_TICK_FROM = 200;
const RING_INSET = 4;
const NEEDLE_INSET = 8;
const TOP = -90;

/** Where everything sits for a dial of this size. */
export function dialFrame(size: number): DialFrame {
  const centre = size / 2;
  const outer = centre - BAND_INSET;
  const tickLength = size > LONG_TICK_FROM ? LONG_TICK : SHORT_TICK;
  return { centre, outer, tickLength, ring: outer - tickLength - RING_INSET };
}

/**
 * The groups scaled so that at most `most` ticks are drawn. A group that has any forms
 * keeps at least one tick, and one that is wholly in stays wholly in: the share drawn
 * never says a finished group is not.
 */
export function scaledGroups(
  groups: readonly DialGroup[],
  most = MOST_DIAL_TICKS,
): readonly DialGroup[] {
  const total = groups.reduce((sum, group) => sum + group.n, 0);
  if (total <= most) return groups;
  const scale = most / total;
  return groups.map((group) => {
    const n = group.n > 0 ? Math.max(1, Math.round(group.n * scale)) : 0;
    const done =
      group.done >= group.n
        ? n
        : Math.min(n - 1, Math.round(group.done * scale));
    return { ...group, n, done: Math.max(0, done) };
  });
}

/** Every tick of the dial, group by group, clockwise from the top. */
export function dialTicks(
  groups: readonly DialGroup[],
  size: number,
  most = MOST_DIAL_TICKS,
): readonly DialTick[] {
  const frame = dialFrame(size);
  const drawn = scaledGroups(groups, most).filter((group) => group.n > 0);
  const total = drawn.reduce((sum, group) => sum + group.n, 0);
  if (total === 0) return [];
  const step = (360 - GROUP_GAP_DEGREES * drawn.length) / total;
  return drawn.flatMap((group, index) => {
    const before = drawn.slice(0, index).reduce((sum, g) => sum + g.n, 0);
    const start =
      TOP + GROUP_GAP_DEGREES / 2 + before * step + index * GROUP_GAP_DEGREES;
    return Array.from({ length: group.n }, (_, i) =>
      tickAt(frame, start + step * (i + 0.5), group.tone, i < group.done),
    );
  });
}

/** The far end of the needle for a share of the dial, 0 at the top and 1 all the way round. */
export function dialNeedle(
  size: number,
  at: number,
): { readonly x: number; readonly y: number } {
  const frame = dialFrame(size);
  const radians = toRadians(TOP + 360 * clamp(at));
  const reach = frame.outer - frame.tickLength - NEEDLE_INSET;
  return {
    x: round(frame.centre + Math.cos(radians) * reach),
    y: round(frame.centre + Math.sin(radians) * reach),
  };
}

function tickAt(
  frame: DialFrame,
  degrees: number,
  tone: TickTone,
  on: boolean,
): DialTick {
  const radians = toRadians(degrees);
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  const inner = frame.outer - frame.tickLength;
  return {
    x1: round(frame.centre + c * inner),
    y1: round(frame.centre + s * inner),
    x2: round(frame.centre + c * frame.outer),
    y2: round(frame.centre + s * frame.outer),
    tone,
    on,
  };
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
const clamp = (share: number) => Math.min(1, Math.max(0, share));
const round = (value: number) => Math.round(value * 10) / 10;
