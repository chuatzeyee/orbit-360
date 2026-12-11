// The front door's own entrances, written against the reel engine's contract and timed
// by its tokens alone. Everything else on the page is one of the engine's base kinds.
import type { Kind, Kinds } from '../../reports/neue-view/engine/engine.contract';
import { SHOW } from '../../reports/neue-view/engine/kinds/base';
import { RING } from '../../reports/neue-view/takeover/ring.kind';

/** A circle opens from a little smaller than it rests, as the cover's orbit does. */
const OPEN: Keyframe[] = [
  { opacity: 0, transform: 'scale(0.82)' },
  { opacity: 1, transform: 'none' },
];

/** The ring where it stands: its line opens, then its ticks land one after another, chapter by chapter. */
const ORBIT: Kind = {
  plan(el, at, { t, raw }) {
    const ticks = Array.from(el.querySelectorAll('.nv-ring__t'));
    raw(el.querySelector('.lp-ring__line'), OPEN, {
      duration: t.stage,
      delay: at,
    });
    const first = at + t.step * 2;
    ticks.forEach((tick, i) =>
      raw(tick, SHOW, { duration: t.short, delay: first + i * t.step }),
    );
    return Math.max(at + t.stage, first + ticks.length * t.step + t.short);
  },
};

/** A bar grows from its start to its length. */
const GROW: Kind = {
  plan(el, at, { t, add }) {
    add(el, [{ transform: 'scaleX(0)' }, { transform: 'none' }], {
      duration: t.stage,
      delay: at,
      easing: t.travel,
    });
    return at + t.stage;
  },
};

/** The ring at the close: its line opens once the field is there, and the strip's ticks come down into it by the reel's own flight. */
const RING_DOWN: Kind = {
  measure: (el, ctx) => RING.measure?.(el, ctx),
  plan(el, at, ctx, measured) {
    ctx.raw(el.querySelector('.lp-ring__line'), OPEN, {
      duration: ctx.t.stage,
      delay: Math.max(at, ctx.clear),
    });
    return RING.plan(el, at, ctx, measured);
  },
};

export const LANDING_KINDS: Kinds = {
  orbit: ORBIT,
  ring: RING_DOWN,
  grow: GROW,
};
