// The choreography of the takeover, as plans: what is animated, through which frames
// and how timed, with nothing played here. Every duration and stagger is a stage token.
import type { KindContext, MotionTokens } from '../engine/engine.contract';
import { RISE, SHOW } from '../engine/kinds/base';
import { SHAPE } from '../engine/shape';
import { type RingBox, atBar, atRest, measureRing } from './ring';

/** One animation to make: on what, through which frames, how timed. */
export interface Step {
  readonly el: Element;
  readonly frames: Keyframe[] | PropertyIndexedKeyframes | null;
  readonly options: KeyframeAnimationOptions;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** What the splash's entrance moves, read from its layout. */
export interface SplashParts {
  readonly ring: RingBox;
  /** The colour a tick takes when its chapter lights, and the one it flies in. */
  readonly lit: string;
  readonly dim: string;
  readonly words: readonly Element[];
  readonly rows: readonly Element[];
}

/** The stage's window when it is the whole viewport. */
export const WHOLE = 'inset(0px 0px 0px 0px round 0px)';

/** The orders of the splash's parts: the data-o of the ring, the name and the first row under it. */
const ORDER = { ring: 1, name: 5, rows: 7 } as const;
/** How much of the ticks' leaving has passed before the first chapter lights. */
const LIGHT_AFTER = 0.6;
/** The steps between two chapters lighting. */
const CHAPTER_STEPS = 1.5;
/** How short a tick is while it flies out of the switch. */
const FLYING = 'scale(1, 0.4)';
const SHOWN_OUT: Keyframe[] = [{ opacity: 1 }, { opacity: 0 }];
const WORD_UP: Keyframe[] = [
  { transform: 'translateY(140%)' },
  { transform: 'none' },
];

/** The stage's window when it is a control's rectangle: inset from each edge of the viewport, rounded as the control is. */
export function clipOf(
  rect: Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>,
  viewport: { readonly width: number; readonly height: number },
  radius: string,
): string {
  return `inset(${rect.top}px ${viewport.width - rect.right}px ${viewport.height - rect.bottom}px ${rect.left}px round ${radius})`;
}

export function centreOf(
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): Point {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Beat 1: the stage grows out of the switch. */
export function grow(stage: Element, clip: string, t: MotionTokens): Step {
  return {
    el: stage,
    frames: { clipPath: [clip, WHOLE] },
    options: { duration: t.back, easing: t.travel },
  };
}

/** Reads what the splash's entrance moves; null for a splash with no ring. A layout read. */
export function measureSplash(section: HTMLElement): SplashParts | null {
  const ring = section.querySelector<HTMLElement>('.nv-ring');
  if (!ring) {
    return null;
  }
  const style = getComputedStyle(ring);
  return {
    ring: measureRing(ring),
    lit: style.color,
    dim: style.getPropertyValue('--nv-line-2').trim() || style.color,
    words: Array.from(section.querySelectorAll('.nv-title .nv-w__i')),
    rows: Array.from(section.querySelectorAll('.nv-meta > div')),
  };
}

/**
 * Beat 2: the ticks fly from the switch into the ring and light chapter by chapter,
 * while the name rises a word at a time with the cycle and the report under it.
 * Gives when the last of it ends, from its start.
 */
export function splashEntrance(
  parts: SplashParts,
  t: MotionTokens,
  origin: Point | null,
  chapters: number,
): { readonly steps: readonly Step[]; readonly end: number } {
  const arriving = { fill: 'backwards', easing: t.arrive } as const;
  const { ring } = parts;
  const ringAt = ORDER.ring * t.step;
  const each = t.step / 4;
  const lightAt = ringAt + ring.ticks.length * each * LIGHT_AFTER;
  const between = CHAPTER_STEPS * t.step;
  const ticks = ring.ticks.flatMap((tick, i): readonly Step[] => {
    const rest = atRest(tick.degrees, ring.radius);
    const from = origin
      ? `translate(${origin.x - ring.cx}px, ${origin.y - ring.cy}px) rotate(0deg) translateY(0px) ${FLYING}`
      : rest;
    return [
      {
        el: tick.el,
        frames: [
          { opacity: 0, transform: from },
          { opacity: 1, transform: rest },
        ],
        options: { duration: t.line, delay: ringAt + i * each, ...arriving },
      },
      {
        el: tick.el,
        frames: { backgroundColor: [parts.dim, parts.lit] },
        options: {
          duration: t.short,
          delay: lightAt + tick.chapter * between,
          ...arriving,
        },
      },
    ];
  });
  const nameAt = ORDER.name * t.step;
  const words = parts.words.map(
    (el, i): Step => ({
      el,
      frames: WORD_UP,
      options: { duration: t.line, delay: nameAt + i * t.step, ...arriving },
    }),
  );
  const rows = parts.rows.map(
    (el, i): Step => ({
      el,
      frames: RISE,
      options: {
        duration: t.long,
        delay: (ORDER.rows + i) * t.step,
        ...arriving,
      },
    }),
  );
  return {
    steps: [...ticks, ...words, ...rows],
    end: Math.max(
      lightAt + (chapters - 1) * between + t.short,
      nameAt + parts.words.length * t.step + t.line,
      (ORDER.rows + parts.rows.length - 1) * t.step + t.long,
    ),
  };
}

/** A wait on the document's own timeline, held on an element so that it ends with what is played there. */
export function hold(el: Element, ms: number): Step {
  return { el, frames: null, options: { duration: ms } };
}

/**
 * Beat 3's own part: the ring comes apart into the strip, every tick to the bar of its
 * page, all of them home when the way back has passed. A page with no bar keeps its tick.
 */
export function ringToStrip(
  box: RingBox,
  ctx: Pick<KindContext, 't' | 'tickBar'>,
): readonly Step[] {
  const { t } = ctx;
  const each = t.step / 14;
  const duration = t.back - (box.ticks.length - 1) * each;
  return box.ticks.flatMap((tick, i): readonly Step[] => {
    const bar = ctx.tickBar(tick.index);
    return bar
      ? [
          {
            el: tick.el,
            frames: {
              transform: [atRest(tick.degrees, box.radius), atBar(bar, box)],
            },
            options: {
              duration,
              delay: i * each,
              easing: t.travel,
              fill: 'both',
            },
          },
        ]
      : [];
  });
}

/** The longest a move of the stage lasts: its own length, and every pair it starts one after another. */
export function gateOf(t: MotionTokens): number {
  return t.stage + SHAPE.pairStaggerMost * (t.step / 4);
}

/** The way back: the scene goes to ink, then the ink draws back into the switch. Both stay as they end. */
export function fold(
  stage: Element,
  ink: Element | null,
  clip: string,
  t: MotionTokens,
): readonly Step[] {
  const back: Step = {
    el: stage,
    frames: { clipPath: [WHOLE, clip] },
    options: {
      delay: t.micro,
      duration: t.back - t.micro,
      easing: t.travel,
      fill: 'forwards',
    },
  };
  return ink
    ? [
        {
          el: ink,
          frames: SHOW,
          options: { duration: t.micro, fill: 'forwards' },
        },
        back,
      ]
    : [back];
}

/** One fade of the whole stage: in, or out to stay. */
export function fade(stage: Element, t: MotionTokens, out: boolean): Step {
  return out
    ? {
        el: stage,
        frames: SHOWN_OUT,
        options: { duration: t.fade, fill: 'forwards' },
      }
    : { el: stage, frames: SHOW, options: { duration: t.fade } };
}
