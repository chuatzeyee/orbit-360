// The motion tokens of the stage, read once from the element that declares them
// (styles/_stage-token-parts.scss), and the curve the engine reads a move's progress from.
// The engine holds no number of its own: what it plays is timed by what is read here.
import type { Curve, MotionTokens } from './engine.contract';

/** A mirror of the token sheet, held equal to it by tokens.spec.ts: what a token that cannot be read falls back to. */
export const DEFAULT_TOKENS: MotionTokens = {
  micro: 120,
  exit: 180,
  short: 220,
  long: 420,
  back: 600,
  line: 640,
  stage: 720,
  draw: 1200,
  dwell: 6000,
  step: 56,
  fade: 180,
  arrive: 'cubic-bezier(0.16, 1, 0.3, 1)',
  leave: 'cubic-bezier(0.7, 0, 0.84, 0)',
  travel: 'cubic-bezier(0.65, 0, 0.35, 1)',
  spring: 'cubic-bezier(0.3, 1.45, 0.5, 1)',
};

type Timed = {
  [K in keyof MotionTokens]: MotionTokens[K] extends number ? K : never;
}[keyof MotionTokens];
type Eased = Exclude<keyof MotionTokens, Timed>;

/** The custom property each duration and the stagger is declared as. */
const TIMES: Readonly<Record<Timed, string>> = {
  micro: '--nv-dur-micro',
  exit: '--nv-dur-exit',
  short: '--nv-dur-short',
  long: '--nv-dur-long',
  back: '--nv-dur-back',
  line: '--nv-dur-line',
  stage: '--nv-dur-stage',
  draw: '--nv-dur-draw',
  dwell: '--nv-dur-dwell',
  step: '--nv-step',
  fade: '--nv-dur-fade',
};

/** The custom property each curve is declared as. */
const CURVES: Readonly<Record<Eased, string>> = {
  arrive: '--nv-arrive',
  leave: '--nv-leave',
  travel: '--nv-travel',
  spring: '--nv-spring',
};

const TIME = /^(-?(?:\d+\.?\d*|\.\d+))(ms|s)$/;
const NUMBER = String.raw`\s*-?(?:\d+\.?\d*|\.\d+)\s*`;
const BEZIER = new RegExp(
  `^cubic-bezier\\(${NUMBER},${NUMBER},${NUMBER},${NUMBER}\\)$`,
);

/** A time in milliseconds, from text in milliseconds or in seconds; anything else is an Error naming the token. */
export function parseMs(text: string, token = 'a duration'): number {
  const [, amount, unit] = TIME.exec(text.trim()) ?? [];
  if (!unit) {
    throw new Error(`The motion token ${token} is not a time: "${text}"`);
  }
  return unit === 's' ? Number(amount) * 1000 : Number(amount);
}

/** The text of a curve as the browser takes it; anything but four numbers of a bezier is an Error naming the token. */
function parseCurve(text: string, token: string): string {
  const curveText = text.trim();
  if (!BEZIER.test(curveText)) {
    throw new Error(`The motion token ${token} is not a curve: "${text}"`);
  }
  return curveText;
}

/**
 * The motion tokens as the stage's element computes them. In development a token that
 * does not parse is an Error naming it; in production it takes its default, so a
 * broken token can never stop Neue opening.
 */
export function readTokens(root: HTMLElement): MotionTokens {
  const style = getComputedStyle(root);
  const read = <K extends keyof MotionTokens>(
    name: K,
    token: string,
    parse: (text: string, token: string) => MotionTokens[K],
  ): MotionTokens[K] => {
    try {
      return parse(style.getPropertyValue(token), token);
    } catch (error) {
      if (ngDevMode) {
        throw error;
      }
      return DEFAULT_TOKENS[name];
    }
  };
  const entries = [
    ...(Object.keys(TIMES) as Timed[]).map(
      (name) => [name, read(name, TIMES[name], parseMs)] as const,
    ),
    ...(Object.keys(CURVES) as Eased[]).map(
      (name) => [name, read(name, CURVES[name], parseCurve)] as const,
    ),
  ];
  return Object.fromEntries(entries) as unknown as MotionTokens;
}

/**
 * A curve as two functions: how far it has gone at a share of its time, and when it
 * has gone a share of its way. Its two ends are held exact.
 */
export function curve(text: string): Curve {
  const [x1 = 0, y1 = 0, x2 = 1, y2 = 1] = (text.match(/-?[\d.]+/g) ?? []).map(
    Number,
  );
  const bezier = (t: number, a: number, b: number): number =>
    3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  const solve = (value: number, a: number, b: number): number => {
    let low = 0;
    let high = 1;
    for (let round = 0; round < 24; round += 1) {
      const middle = (low + high) / 2;
      if (bezier(middle, a, b) < value) {
        low = middle;
      } else {
        high = middle;
      }
    }
    return (low + high) / 2;
  };
  const between = (
    value: number,
    from: readonly [number, number],
    to: readonly [number, number],
  ): number => {
    if (value <= 0) {
      return 0;
    }
    return value >= 1 ? 1 : bezier(solve(value, ...from), ...to);
  };
  return {
    at: (x) => between(x, [x1, x2], [y1, y2]),
    when: (p) => between(p, [y1, y2], [x1, x2]),
  };
}

/** The tokens at a theme's pace: every duration and the stagger times the multiplier, the hold of a page as it is. */
export function paced(t: MotionTokens, pace: number): MotionTokens {
  if (pace === 1 || !(pace > 0)) {
    return t;
  }
  const timed = (Object.keys(TIMES) as Timed[])
    .filter((name) => name !== 'dwell')
    .map((name) => [name, Math.round(t[name] * pace)] as const);
  return { ...t, ...Object.fromEntries(timed) };
}
