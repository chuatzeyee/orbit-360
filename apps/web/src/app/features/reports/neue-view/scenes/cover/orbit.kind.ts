// The cover's own entrance: the orbit opens ring by ring from the middle, and then the
// ticks land round it, one after another. Every duration and stagger is a stage token.
import type { Kind, Kinds } from '../../engine/engine.contract';
import { SHOW } from '../../engine/kinds/base';

/** A ring opens from a little smaller than it rests. */
const OPEN: Keyframe[] = [
  { opacity: 0, transform: 'scale(0.82)' },
  { opacity: 1, transform: 'none' },
];

export const ORBIT: Kind = {
  plan(el, at, ctx) {
    const { t } = ctx;
    const start = Math.max(at, ctx.clear);
    const rings = Array.from(el.querySelectorAll('.nv-orbit__ring'));
    const ticks = Array.from(el.querySelectorAll('.nv-orbit__t'));
    rings.forEach((ring, i) =>
      ctx.raw(ring, OPEN, { duration: t.stage, delay: start + i * t.step }),
    );
    // The ticks follow the last ring; a crowded orbit shares twelve steps between them.
    const first = start + rings.length * t.step;
    const each = Math.min(t.step, (12 * t.step) / Math.max(1, ticks.length));
    ticks.forEach((tick, i) =>
      ctx.raw(tick, SHOW, { duration: t.short, delay: first + i * each }),
    );
    ctx.raw(el.querySelector('.nv-orbit__hub'), SHOW, {
      duration: t.long,
      delay: first,
    });
    return Math.max(
      first + t.long,
      first + ticks.length * each + t.short,
      start + rings.length * t.step + t.stage,
    );
  },
};

export const ORBIT_KINDS: Kinds = { orbit: ORBIT };
