// A scene's entrance: every [data-in] plays its kind at its order, every [data-count]
// counts up. The layout
// reads of a scene taken first and its animations queued and played after, so that a
// move can read everything it needs before anything of it is animated.
import type { Wait } from './after';
import type {
  Bar,
  Curve,
  KindContext,
  Kinds,
  MotionTokens,
  NeueEngine,
} from './engine.contract';
import { BASE_KINDS, SHOW } from './kinds/base';

export type EnterOptions = Parameters<NeueEngine['enter']>[1];

/** What an entrance is played with: the engine's tokens and curves, its strip and its timer. */
export interface EntranceEnv {
  readonly t: MotionTokens;
  readonly arrive: Curve;
  readonly travel: Curve;
  tickBar(i: number): Bar | null;
  after(ms: number, run: () => void): Wait;
  /** Told of a data-in that names a kind nobody wrote. */
  unknown(kind: string, scene: HTMLElement): void;
}

/** A figure that counts up: its element, the text it ends on, and when it starts, from now. */
export interface Count {
  readonly el: HTMLElement;
  readonly text: string;
  readonly at: number;
}

/** An entrance that was measured and planned, and not yet played. */
export interface Entrance {
  /** When it ends, from the moment it is played. */
  readonly end: number;
  play(): Run;
}

/** An entrance that is playing, or has played. */
export interface Run {
  /** Stops it where it is and leaves the scene at rest. */
  stop(): void;
}

interface Queued {
  readonly el: Element;
  readonly frames: Keyframe[] | PropertyIndexedKeyframes;
  readonly options: KeyframeAnimationOptions;
}

const NONE: ReadonlySet<Element> = new Set();

const orderOf = (el: Element): number =>
  Number(el.closest<HTMLElement>('[data-o]')?.dataset['o'] ?? 0);

/** The delay a block asks before its parts come on, in milliseconds. */
const delayOf = (el: Element): number =>
  Number(el.closest<HTMLElement>('[data-delay]')?.dataset['delay'] ?? 0) || 0;

/** The length a block asks its parts to take, in milliseconds; null for the kind's own. */
const durOf = (el: Element): number | null =>
  Number(el.closest<HTMLElement>('[data-dur]')?.dataset['dur'] ?? 0) || null;

const isCarried = (el: Element, carried: ReadonlySet<Element>): boolean => {
  for (const held of carried) {
    if (held === el || held.contains(el)) {
      return true;
    }
  }
  return false;
};

/** What to animate in place of `el` when something inside it is being carried: its parts, without the carried ones. */
export function spread(
  el: Element,
  carried: ReadonlySet<Element>,
): readonly Element[] {
  if (carried.size === 0) {
    return [el];
  }
  if (isCarried(el, carried)) {
    return [];
  }
  if (![...carried].some((held) => el.contains(held))) {
    return [el];
  }
  return Array.from(el.children).flatMap((child) => spread(child, carried));
}

/** The text of a counting figure at a share of its time: the same decimals as the text it ends on. */
export function countText(to: string, share: number, arrive: Curve): string {
  const places = (to.split('.')[1] ?? '').length;
  return (Number(to) * arrive.at(share)).toFixed(places);
}

/**
 * The figures of a scene that count, with when each starts: a step after its order,
 * or, in a table whose rows arrive one by one, with its own row.
 */
export function countsOf(
  scene: HTMLElement,
  base: number,
  carried: ReadonlySet<Element>,
  t: MotionTokens,
): readonly Count[] {
  return Array.from(scene.querySelectorAll<HTMLElement>('[data-count]'))
    .filter((el) => !isCarried(el, carried))
    .map((el) => {
      const row = el.closest<HTMLTableRowElement>('tbody[data-in="rows"] tr');
      const own = row ? row.sectionRowIndex * (t.step / 2) : t.step;
      return {
        el,
        text: el.dataset['count'] ?? '',
        at: base + orderOf(el) * t.step + own,
      };
    });
}

/** Writes a figure's text into the node the template made, so that the template still holds it. */
function write(el: HTMLElement, text: string): void {
  const node = el.firstChild;
  if (node?.nodeType === Node.TEXT_NODE && node.nextSibling === null) {
    if (node.nodeValue !== text) {
      node.nodeValue = text;
    }
  } else {
    el.textContent = text;
  }
}

const now = (): number =>
  Number(globalThis.document?.timeline?.currentTime ?? performance.now());

/**
 * Measures and plans a scene's entrance, and animates nothing: `base` is when its
 * first thing may move, `clear` when the field has covered the stage, `carried` the
 * things already on their way in.
 */
export function planEntrance(
  scene: HTMLElement,
  options: EnterOptions,
  env: EntranceEnv,
): Entrance {
  const { t } = env;
  const base = options.base ?? 0;
  const carried = options.carried ?? NONE;
  const kinds: Kinds = { ...options.kinds, ...BASE_KINDS };
  const queue: Queued[] = [];
  const waits: (readonly [() => void, number])[] = [];
  const raw: KindContext['raw'] = (el, frames, given) => {
    if (el) {
      const dur = durOf(el);
      queue.push({
        el,
        frames,
        options: {
          fill: 'backwards',
          easing: t.arrive,
          ...given,
          ...(dur === null ? {} : { duration: dur }),
        },
      });
    }
  };
  const ctx: KindContext = {
    t,
    travel: env.travel,
    base,
    clear: options.clear ?? base,
    raw,
    add: (el, frames, given) => {
      if (el) {
        spread(el, carried).forEach((part) => raw(part, frames, given));
      }
    },
    carried: (el) => isCarried(el, carried),
    later: (run, ms) => waits.push([run, ms]),
    tickBar: (i) => env.tickBar(i),
    origin: options.origin ?? null,
  };

  // Every layout read of the scene, before anything is planned or played.
  const things = Array.from(
    scene.querySelectorAll<HTMLElement>('[data-in]'),
    (el) => {
      const name = el.dataset['in'] ?? '';
      const known = Object.hasOwn(kinds, name);
      if (!known) {
        env.unknown(name, scene);
      }
      const kind = known ? kinds[name] : BASE_KINDS['fade'];
      return {
        el,
        kind,
        at: base + orderOf(el) * t.step + delayOf(el),
        measured: kind.measure?.(el, ctx),
      };
    },
  );
  const counts = countsOf(scene, base, carried, t);
  // A rating's chip takes its band's wash and ink only when its figure has landed.
  const chips = counts.flatMap(({ el, at }) => {
    const chip = el.closest<HTMLElement>('.nv-wash--live');
    if (!chip) {
      return [];
    }
    const style = getComputedStyle(chip);
    const plain = style.getPropertyValue('--nv-fg').trim();
    return [{ chip, land: at + t.stage - t.short, plain, toned: style.color }];
  });

  let end = base;
  for (const { el, kind, at, measured } of things) {
    end = Math.max(
      end,
      kind.plan(el, at, ctx, measured),
      at + (durOf(el) ?? 0),
    );
  }
  for (const { chip, land, plain, toned } of chips) {
    const landing = { duration: t.short, delay: land };
    raw(chip.querySelector('.nv-wash__bg'), SHOW, landing);
    raw(chip, { color: [plain, toned] }, landing);
  }
  for (const { at } of counts) {
    end = Math.max(end, at + t.stage);
  }

  return { end, play: () => play(queue, waits, counts, env) };
}

function play(
  queue: readonly Queued[],
  waits: readonly (readonly [() => void, number])[],
  counts: readonly Count[],
  { t, arrive, after }: EntranceEnv,
): Run {
  const animations = queue.map(({ el, frames, options }) =>
    el.animate(frames, options),
  );
  const timers = waits.map(([run, ms]) => after(ms, run));
  let asked = 0;
  if (counts.length > 0 && typeof requestAnimationFrame === 'function') {
    counts.forEach(({ el, text }) => write(el, countText(text, 0, arrive)));
    const from = now();
    const frame = (): void => {
      const passed = now() - from;
      let going = false;
      for (const { el, text, at } of counts) {
        const share = Math.min(1, Math.max(0, (passed - at) / t.stage));
        // At its end a figure is the text as it was written, whatever its form.
        write(el, share < 1 ? countText(text, share, arrive) : text);
        going ||= share < 1;
      }
      asked = going ? requestAnimationFrame(frame) : 0;
    };
    asked = requestAnimationFrame(frame);
  }
  return {
    stop(): void {
      animations.forEach((animation) => animation.cancel());
      timers.forEach((timer) => timer.cancel());
      if (asked) {
        cancelAnimationFrame(asked);
        asked = 0;
      }
      counts.forEach(({ el, text }) => write(el, text));
    },
  };
}
