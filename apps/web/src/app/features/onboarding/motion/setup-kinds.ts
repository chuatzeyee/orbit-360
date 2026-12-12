// The set-up's own entrances, written against the reel engine's contract and timed by
// its tokens alone: no duration and no curve is written here. Every one of them moves
// by transform and opacity and by nothing else, so that a phone keeps its frames.
import type {
  Kind,
  KindContext,
  Kinds,
} from '../../reports/neue-view/engine/engine.contract';
import { RISE, SHOW } from '../../reports/neue-view/engine/kinds/base';

/** A circle opens from a little smaller than it rests, as the cover's orbit does. */
const OPEN: Keyframe[] = [
  { opacity: 0, transform: 'scale(0.82)' },
  { opacity: 1, transform: 'none' },
];
const ACROSS: Keyframe[] = [
  { opacity: 0, transform: 'scaleX(0)' },
  { opacity: 1, transform: 'none' },
];
const DOWN: Keyframe[] = [{ transform: 'scaleY(0)' }, { transform: 'none' }];
const NEAR: Keyframe[] = [
  { opacity: 0, transform: 'scale(0.96)' },
  { opacity: 1, transform: 'none' },
];
const LAND: Keyframe[] = [
  { opacity: 0, transform: 'translateY(16px) scale(0.82)' },
  { opacity: 1, transform: 'none' },
];

/** The shares of a ring's flight: where it is still whole, and how flat it lies as a rail. */
export const UNROLL = { whole: 0.62, flat: 0.06 } as const;

/** A level's rail grows along its length. */
const TIER: Kind = {
  plan(el, at, { t, add }) {
    add(el, ACROSS, { duration: t.line, delay: at, easing: t.travel });
    return at + t.line;
  },
};

/** A connector grows down from the rail above. */
const LINK: Kind = {
  plan(el, at, { t, add }) {
    add(el, DOWN, { duration: t.short, delay: at, easing: t.travel });
    return at + t.short;
  },
};

/** A dot that stands for a unit, or a mark that lands: it springs open. */
const NODE: Kind = {
  plan(el, at, { t, add }) {
    add(el, OPEN, { duration: t.long, delay: at, easing: t.spring });
    return at + t.long;
  },
};

/** A person takes a seat: up into place, and settles. */
const SEAT: Kind = {
  plan(el, at, { t, add }) {
    add(el, LAND, { duration: t.long, delay: at, easing: t.spring });
    return at + t.long;
  },
};

/** An arc of the ring comes on where it stands. */
const ARC: Kind = {
  plan(el, at, { t, add }) {
    add(el, NEAR, { duration: t.long, delay: at });
    return at + t.long;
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

/** Children that land one after another, half a step apart: dots on a rail, seats on an orbit. */
const NODES: Kind = {
  plan(el, at, { t, add }) {
    const each = t.step / 2;
    const all = Array.from(el.children);
    all.forEach((child, i) =>
      add(child, OPEN, {
        duration: t.long,
        delay: at + i * each,
        easing: t.spring,
      }),
    );
    return at + all.length * each + t.long;
  },
};

/** Children that grow one after another, a step apart: the bars of a scale. */
const BARS: Kind = {
  plan(el, at, { t, add }) {
    const all = Array.from(el.children);
    const each = Math.min(t.step, (8 * t.step) / Math.max(1, all.length));
    all.forEach((child, i) =>
      add(child, [{ transform: 'scaleX(0)' }, { transform: 'none' }], {
        duration: t.long,
        delay: at + i * each,
        easing: t.travel,
      }),
    );
    return at + all.length * each + t.long;
  },
};

/** The orbits behind a mark open from the middle, a step apart, and then their planets land. */
const ORBIT: Kind = {
  plan(el, at, { t, raw }) {
    const rings = Array.from(el.querySelectorAll('.wz-orb'));
    const dots = Array.from(el.querySelectorAll('.wz-planet'));
    rings.forEach((ring, i) =>
      raw(ring, OPEN, { duration: t.stage, delay: at + i * t.step }),
    );
    const first = at + rings.length * t.step;
    dots.forEach((dot, i) =>
      raw(dot, SHOW, { duration: t.short, delay: first + i * t.step }),
    );
    return Math.max(
      at + rings.length * t.step + t.stage,
      first + dots.length * t.step + t.short,
    );
  },
};

/** Two arcs close on what they guard. */
const CLASP: Kind = {
  plan(el, at, { t, raw }) {
    const [left, right] = Array.from(el.querySelectorAll('.wz-clasp'));
    const turn = (from: string): Keyframe[] => [
      { opacity: 0, transform: `rotate(${from})` },
      { opacity: 1, transform: 'none' },
    ];
    raw(left ?? null, turn('-48deg'), {
      duration: t.stage,
      delay: at,
      easing: t.travel,
    });
    raw(right ?? null, turn('48deg'), {
      duration: t.stage,
      delay: at,
      easing: t.travel,
    });
    raw(el.querySelector('.wz-guarded'), OPEN, {
      duration: t.long,
      delay: at + t.long,
      easing: t.spring,
    });
    return at + t.stage + t.long;
  },
};

/** Once, on arrival: a mark breathes. */
const BREATH: Kind = {
  plan(el, at, { t, raw }) {
    raw(
      el,
      [
        { transform: 'none' },
        { transform: 'scale(1.04)' },
        { transform: 'none' },
      ],
      { duration: t.back, delay: at, easing: t.travel, fill: 'none' },
    );
    return at + t.back;
  },
};

/** The set-up's ring arrives: its track opens, and its arcs come on round it one after another. */
const RING_IN: Kind = {
  plan(el, at, { t, raw }) {
    const [track, ...arcs] = Array.from(el.querySelectorAll('.layer'));
    raw(track ?? null, OPEN, { duration: t.stage, delay: at });
    // An arc ends at whatever its step's state makes it: only its start is given.
    arcs.forEach((arc, i) =>
      raw(arc, [{ opacity: 0, transform: 'scale(0.82)' }, { transform: 'none' }], {
        duration: t.stage,
        delay: at + (i + 1) * t.step,
      }),
    );
    raw(el.querySelector('.centre'), OPEN, {
      duration: t.long,
      delay: at + t.short,
      easing: t.spring,
    });
    return at + arcs.length * t.step + t.stage;
  },
};

/** A word gives way to another where it stands. */
const SWAP: Kind = {
  plan(el, at, { t, raw }) {
    raw(el, [{ opacity: 0.2 }, { opacity: 1 }], {
      duration: t.micro,
      delay: at,
      fill: 'none',
    });
    return at + t.micro;
  },
};

interface Box {
  readonly cx: number;
  readonly cy: number;
  readonly width: number;
}

interface Unrolled {
  readonly rings: readonly Box[];
  readonly rails: readonly Box[];
}

const boxOf = (el: Element): Box => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { cx: left + width / 2, cy: top + height / 2, width };
};

/** One level of the drawing arrives: its connector, its rail, its dots, its name. */
export function planTier(tier: Element, at: number, ctx: KindContext): number {
  const { t, raw } = ctx;
  raw(tier.querySelector('.wz-trunk'), DOWN, {
    duration: t.short,
    delay: at,
    easing: t.travel,
  });
  raw(tier.querySelector('.wz-rail'), ACROSS, {
    duration: t.long,
    delay: at,
    easing: t.travel,
  });
  raw(tier.querySelector('.wz-lab'), RISE, { duration: t.long, delay: at });
  const beads = Array.from(tier.querySelectorAll('.wz-bead'));
  const first = at + t.short;
  beads.forEach((bead, i) =>
    raw(bead, OPEN, {
      duration: t.long,
      delay: first + i * (t.step / 2),
      easing: t.spring,
    }),
  );
  return first + beads.length * (t.step / 2) + t.long;
}

const TIER_IN: Kind = { plan: planTier };

/**
 * The signature of the structure: each ring of the orbit leaves the mark, the
 * innermost first, flies to its level and lies down flat as that level's rail
 * grows from where it lands, so that the mark is seen to unroll into the
 * hierarchy. Then the connectors grow and the dots land.
 */
const UNROLL_KIND: Kind = {
  measure(el): Unrolled {
    return {
      rings: Array.from(el.querySelectorAll('.wz-mr'), boxOf),
      rails: Array.from(el.querySelectorAll('.wz-rail'), boxOf),
    };
  },
  plan(el, at, ctx, measured) {
    const { t, raw } = ctx;
    const { rings, rails } = measured as Unrolled;
    const marks = Array.from(el.querySelectorAll('.wz-mr'));
    const flyers = Array.from(el.querySelectorAll('.wz-fly'));
    const tiers = Array.from(el.querySelectorAll('.wz-tier'));
    raw(el.querySelector('.wz-hub'), OPEN, {
      duration: t.long,
      delay: at,
      easing: t.spring,
    });
    let end = at + t.long;
    tiers.forEach((tier, i) => {
      const start = at + i * t.step * 2;
      raw(marks[i] ?? null, NEAR, { duration: t.long, delay: start });
      const ring = rings[i];
      const rail = rails[i];
      const flyer = flyers[i];
      if (ring && rail && flyer && ring.width > 0) {
        const across = rail.width / ring.width;
        raw(
          flyer,
          [
            { opacity: 0, transform: 'none' },
            { opacity: 1, transform: 'none', offset: 0.08 },
            {
              opacity: 1,
              transform: `translate(${(rail.cx - ring.cx) * UNROLL.whole}px, ${(rail.cy - ring.cy) * UNROLL.whole}px) scale(${1 + (across - 1) * 0.4}, 0.5)`,
              offset: UNROLL.whole,
            },
            {
              opacity: 0,
              transform: `translate(${rail.cx - ring.cx}px, ${rail.cy - ring.cy}px) scale(${across}, ${UNROLL.flat})`,
            },
          ],
          { duration: t.back, delay: start, easing: t.travel },
        );
      }
      end = Math.max(end, planTier(tier, start + t.short, ctx));
    });
    return end;
  },
};

export const SETUP_KINDS: Kinds = {
  tier: TIER,
  link: LINK,
  node: NODE,
  seat: SEAT,
  arc: ARC,
  grow: GROW,
  nodes: NODES,
  bars: BARS,
  orbit: ORBIT,
  clasp: CLASP,
  breath: BREATH,
  ring: RING_IN,
  swap: SWAP,
  'tier-in': TIER_IN,
  unroll: UNROLL_KIND,
};
