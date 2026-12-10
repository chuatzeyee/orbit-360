// The turn of a page, as a single plan. Going on, the new page is uncovered through
// its window on top of the old one; anything the two pages share crosses the window's
// edge in step with it; the old page's words clear out first and the new page's words
// come in behind the edge. Going back replays the old page's window in reverse above
// the page before it, which is already at rest. All measuring of the layout happens
// ahead of the first animation.
import type { NeueEntrance } from '../deck/deck.types';
import type { NeueEngine } from './engine.contract';
import { type EntranceEnv, type Run, planEntrance, spread } from './enter';
import { pairsOf } from './pairs';
import { SHAPE, clearShare, leadOf } from './shape';

export type Move = Parameters<NeueEngine['move']>[0];

/** A move that is playing. */
export interface Moving {
  /** When the entrance of the arriving scene ends, from the start of the move; 0 where it plays none. */
  readonly entranceEnd: number;
  /** The entrance of the arriving scene, which plays on after the move. */
  readonly entrance: Run | null;
  /** The animation whose end is the end of the move. */
  readonly gate: Animation;
  /** Lets go of everything the move holds, and leaves both scenes where the move would have left them. */
  end(): void;
}

const GONE: Keyframe[] = [
  { opacity: 1, transform: 'none' },
  { opacity: 0, transform: 'translateY(-8px)' },
];
/** What a carried thing turns about, so that its left edge and its middle line are what travel. */
const ORIGIN = '0 50%';

const kindOf = (scene: HTMLElement): NeueEntrance =>
  (scene.dataset['enter'] ?? 'split') as NeueEntrance;

/** Opens (or, reversed, closes) a window on `el`: the window moves one way and its page the other, so the page stands still. */
export function windowOf(
  el: Element | null,
  kind: NeueEntrance,
  options: KeyframeAnimationOptions,
): Animation[] {
  if (!el) {
    return [];
  }
  if (kind === 'cut') {
    // A cut: the window is open from the first frame.
    return [el.animate({ clipPath: ['inset(0)', 'inset(0)'] }, options)];
  }
  const axis = kind === 'wipe' ? 'X' : kind === 'rise' ? 'Y' : null;
  if (!axis) {
    return [
      el.animate(
        { clipPath: ['inset(50% 0 50% 0)', 'inset(0 0 0 0)'] },
        options,
      ),
    ];
  }
  // A wipe comes in from the left, a rise from below; the page starts as far the other way.
  const [edge, page] = kind === 'wipe' ? ['-100%', '100%'] : ['100%', '-100%'];
  const slide = (from: string): PropertyIndexedKeyframes => ({
    transform: [`translate${axis}(${from})`, `translate${axis}(0)`],
  });
  const inner = el.firstElementChild;
  return [
    el.animate(slide(edge), options),
    ...(inner ? [inner.animate(slide(page), options)] : []),
  ];
}

/** Plays a move forward. `stage` is the element the scenes fill. */
export function playForward(
  m: Move,
  stage: HTMLElement,
  env: EntranceEnv,
): Moving {
  const { t } = env;
  const { from, to } = m;
  const kind = kindOf(to);
  const body = to.querySelector('.nv-scene__body');
  if (body) {
    body.scrollTop = 0;
  }

  // Every layout read of the move, before anything of it is animated.
  const box = stage.getBoundingClientRect();
  const bar =
    parseFloat(getComputedStyle(stage).getPropertyValue('--nv-bar-top')) || 0;
  const pairs = pairsOf(from, to, {
    width: box.width,
    height: box.height,
    bar,
  });
  const title = to.querySelector('.nv-title');
  const titleCarried = pairs.some(({ dst }) =>
    dst.classList.contains('nv-title'),
  );
  const share =
    title && !titleCarried
      ? clearShare(kind, title.getBoundingClientRect(), box)
      : SHAPE.clearMin;
  const entrance = planEntrance(
    to,
    {
      kinds: m.kinds,
      base: leadOf(t, env.travel, share, titleCarried),
      clear: t.stage,
      carried: new Set(pairs.map(({ dst }) => dst)),
    },
    env,
  );

  const window = { duration: t.stage, easing: t.travel };
  const last = Math.min(pairs.length, SHAPE.pairStaggerMost);
  const animations: Animation[] = [];
  // What both scenes hold travels on both sides of the edge: the old one in the old colours, the new one in the new.
  const origins = pairs.flatMap(({ src, dst }) =>
    [src, dst].map((el) => [el, el.style.transformOrigin] as const),
  );
  origins.forEach(([el]) => (el.style.transformOrigin = ORIGIN));
  pairs.forEach(({ src, dst, scale, x, y }, n) => {
    const carry = {
      ...window,
      delay: Math.min(n, SHAPE.pairStaggerMost) * (t.step / 4),
      fill: 'both' as const,
    };
    animations.push(
      src.animate(
        {
          transform: ['none', `translate(${x}px, ${y}px) scale(${scale})`],
        },
        carry,
      ),
      dst.animate(
        {
          transform: [
            `translate(${-x}px, ${-y}px) scale(${1 / scale})`,
            'none',
          ],
        },
        carry,
      ),
    );
  });
  // What the takeover adds: its ring coming apart into the strip.
  const extras = m.extras?.({ t, tickBar: (i) => env.tickBar(i) }) ?? [];
  animations.push(
    ...extras,
    ...windowOf(to, kind, window),
    ...windowOf(m.chrome, kind, window),
  );
  // The words of the page that leaves clear out, faster than they arrived; what is carried, or flown by the takeover, stays out of it.
  const kept = new Set<Element>(pairs.map(({ src }) => src));
  for (const { effect } of extras) {
    const target = (effect as KeyframeEffect | null)?.target;
    if (target) {
      kept.add(target);
    }
  }
  const units = Array.from(from.querySelectorAll('[data-in]')).filter(
    (el) => !el.parentElement?.closest('[data-in]'),
  );
  for (const unit of units) {
    for (const el of spread(unit, kept)) {
      animations.push(
        el.animate(GONE, {
          duration: t.exit,
          easing: t.leave,
          fill: 'forwards',
        }),
      );
    }
  }
  const run = entrance.play();
  const gate = to.animate(
    { opacity: [1, 1] },
    { duration: t.stage + last * (t.step / 4) },
  );
  animations.push(gate);

  return {
    entranceEnd: entrance.end,
    entrance: run,
    gate,
    end(): void {
      animations.forEach((animation) => animation.cancel());
      origins.forEach(([el, origin]) => (el.style.transformOrigin = origin));
    },
  };
}

/** Plays a move back: the leaving scene's own entrance run the other way, over the earlier scene at rest. */
export function playBack(m: Move, env: EntranceEnv): Moving {
  const { t } = env;
  const kind = kindOf(m.from);
  const closing: KeyframeAnimationOptions = {
    duration: t.back,
    easing: t.travel,
    direction: 'reverse',
    fill: 'both',
  };
  const animations = [
    ...windowOf(m.from, kind, closing),
    ...windowOf(m.ghost, kind, closing),
  ];
  return {
    entranceEnd: 0,
    entrance: null,
    gate: animations[0],
    end(): void {
      // Held at their closed end and never cancelled: the scene that left stays out of
      // sight until the stage drops it, where a cancelled window would show it whole again.
      animations.forEach((animation) => animation.finish());
    },
  };
}
