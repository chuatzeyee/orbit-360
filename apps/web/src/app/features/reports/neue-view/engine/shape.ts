// The shape of a move, as shares and counts, named in one place. None is a duration: those are
// the stage's tokens.
import type { NeueEntrance } from '../deck/deck.types';
import type { Curve, MotionTokens } from './engine.contract';

export const SHAPE = {
  /** The least and the most of its way a field has gone before the words follow it. */
  clearMin: 0.2,
  clearMax: 0.72,
  /** How far the move has gone before the words follow a title that is being carried in. */
  leadWhenTitleCarried: 0.6,
  /** How much of the stage's width a wipe must have passed of a wide title. */
  wipeTitleShare: 0.3,
  /** The carried things that start one after another; the rest start with the last of them. */
  pairStaggerMost: 6,
  /**
   * The budget of a title, as a share of the stage's crossing: its last word has
   * started by then, from the press (five sixths of the crossing, which is the 600 of
   * the motion system's budget).
   */
  titleBy: 5 / 6,
} as const;

/** The share of its way a field has gone when its edge has passed the title. */
export function clearShare(
  kind: NeueEntrance,
  title: DOMRect,
  stage: { readonly width: number; readonly height: number },
): number {
  const { width, height } = stage;
  const share = {
    wipe:
      (title.left + Math.min(title.width, width * SHAPE.wipeTitleShare)) /
      width,
    rise: (height - title.bottom) / height,
    split: Math.abs(height / 2 - title.top) / (height / 2),
    // A cut covers the stage at once.
    cut: 0,
  }[kind];
  // A stage with no size yet gives no share at all: the least stands in.
  return Math.min(
    SHAPE.clearMax,
    Math.max(SHAPE.clearMin, Number.isFinite(share) ? share : 0),
  );
}

/** When the entrance of the arriving scene may start, from the start of the move. */
export function leadOf(
  t: MotionTokens,
  travel: Curve,
  share: number,
  titleCarried: boolean,
): number {
  // The words follow the edge; where the title itself is being carried in, they wait until it is nearly home.
  return (
    t.stage * (titleCarried ? SHAPE.leadWhenTitleCarried : travel.when(share))
  );
}
