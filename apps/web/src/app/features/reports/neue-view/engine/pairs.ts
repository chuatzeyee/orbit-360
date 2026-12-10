// What two scenes both hold: each such thing travels from its place in the one to its
// place in the other. Layout reads only.

/** A thing carried between two scenes: how far its place moves and how much it grows. */
export interface Pair {
  readonly src: HTMLElement;
  readonly dst: HTMLElement;
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

/** The pairs of two scenes that are both laid out; `bar` is the height of the top bar. */
export function pairsOf(
  from: HTMLElement,
  to: HTMLElement,
  stage: {
    readonly width: number;
    readonly height: number;
    readonly bar: number;
  },
): readonly Pair[] {
  const onStage = (r: DOMRect): boolean =>
    r.width > 0 &&
    r.bottom > stage.bar &&
    r.top < stage.height - stage.bar &&
    r.right > 0 &&
    r.left < stage.width;
  const held = new Map(
    Array.from(
      from.querySelectorAll<HTMLElement>('[data-carry]'),
      (el) => [el.dataset['carry'], el] as const,
    ),
  );
  const pairs: Pair[] = [];
  for (const dst of Array.from(
    to.querySelectorAll<HTMLElement>('[data-carry]'),
  )) {
    const src = held.get(dst.dataset['carry']);
    if (!src) {
      continue;
    }
    const a = src.getBoundingClientRect();
    const b = dst.getBoundingClientRect();
    if (!onStage(a) || !onStage(b)) {
      continue;
    }
    const scale =
      dst.dataset['fit'] === 'font'
        ? parseFloat(getComputedStyle(dst).fontSize) /
          parseFloat(getComputedStyle(src).fontSize)
        : b.height / a.height;
    if (Number.isFinite(scale) && scale > 0) {
      pairs.push({
        src,
        dst,
        scale,
        x: b.left - a.left,
        y: b.top + b.height / 2 - (a.top + a.height / 2),
      });
    }
  }
  return pairs;
}
