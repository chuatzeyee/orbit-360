// The entrances every scene may name in data-in: rise, fade, rule, words, draw, ticks.
// A scene's own entrances travel
// with its module.
import type { Kinds } from '../engine.contract';
import { SHAPE } from '../shape';

/** Comes up into its place as it appears. */
export const RISE: Keyframe[] = [
  { opacity: 0, transform: 'translateY(16px)' },
  { opacity: 1, transform: 'none' },
];
/** Appears where it stands. */
export const SHOW: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];

/**
 * The length a path draws along, in the units its dashes are measured in: its own
 * length, or that length on the screen where its stroke does not scale with it. Null
 * where the element cannot say (the unit runner's paths). A layout read.
 */
export function pathLength(path: Element): number | null {
  const d = path as Partial<SVGGeometryElement> & Element;
  if (typeof d.getTotalLength !== 'function') {
    return null;
  }
  const fixed = getComputedStyle(d).vectorEffect === 'non-scaling-stroke';
  return d.getTotalLength() * (fixed ? (d.getScreenCTM?.()?.a ?? 1) : 1);
}

/** A path drawn along its length: its dash drawn back from a whole length to none. */
export function dashFrames(length: number): Keyframe[] {
  return [
    { strokeDasharray: length, strokeDashoffset: length },
    { strokeDasharray: length, strokeDashoffset: 0 },
  ];
}

export const BASE_KINDS: Kinds = {
  rise: {
    plan(el, at, { t, add }) {
      add(el, RISE, { duration: t.long, delay: at });
      return at + t.long;
    },
  },
  fade: {
    plan(el, at, { t, add }) {
      add(el, SHOW, { duration: t.long, delay: at });
      return at + t.long;
    },
  },
  rule: {
    plan(el, at, { t, add }) {
      add(el, [{ transform: 'scaleX(0)' }, { transform: 'none' }], {
        duration: t.line,
        delay: at,
        easing: t.travel,
      });
      return at + t.line;
    },
  },
  // A title rises a word at a time, each through its own window. A long one shares what
  // is left of the title's budget between its words, so that its last word starts on time.
  words: {
    plan(el, at, { t, add, carried }) {
      if (carried(el)) {
        return at;
      }
      const words = Array.from(el.querySelectorAll('.nv-w__i'));
      const left = Math.max(0, t.stage * SHAPE.titleBy - at);
      const each = Math.min(t.step, left / Math.max(1, words.length - 1));
      words.forEach((word, i) =>
        add(word, [{ transform: 'translateY(140%)' }, { transform: 'none' }], {
          duration: t.line,
          delay: at + i * each,
        }),
      );
      return at + words.length * each + t.line;
    },
  },
  // A mark is drawn along its paths, one half a step after the other.
  draw: {
    measure(el) {
      return Array.from(el.querySelectorAll('.nv-d'), pathLength);
    },
    plan(el, at, { t, add, carried }, measured) {
      if (carried(el)) {
        return at;
      }
      const lengths = measured as readonly (number | null)[];
      Array.from(el.querySelectorAll('.nv-d')).forEach((path, i) => {
        const length = lengths[i];
        if (length != null) {
          add(path, dashFrames(length), {
            duration: t.line,
            delay: at + i * (t.step / 2),
            easing: t.travel,
          });
        }
      });
      return at + lengths.length * (t.step / 2) + t.line;
    },
  },
  // A strip of ticks lands one after another; a long strip shares six steps between them.
  ticks: {
    plan(el, at, { t, add }) {
      const ticks = Array.from(el.children);
      const each = Math.min(t.step / 2, (6 * t.step) / ticks.length);
      ticks.forEach((tick, i) =>
        add(
          tick,
          [
            { opacity: 0, transform: 'scaleY(0.4)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: t.short, delay: at + i * each },
        ),
      );
      return at + ticks.length * each + t.short;
    },
  },
};
