/**
 * A walkthrough as pure state: a short row of marks, each pointing at one
 * real control, and which of them is shown. Nothing here touches the page.
 */
export interface TourMark {
  /** The control pointed at: a selector that finds it on the page. */
  readonly target: string;
  /** Two to five words. */
  readonly label: string;
}

export interface TourState {
  readonly marks: readonly TourMark[];
  /** The mark shown, from 0; null while the walkthrough is closed. */
  readonly at: number | null;
}

export const CLOSED: TourState = { marks: [], at: null };

/** The most marks a walkthrough shows. */
export const MOST_MARKS = 5;

/** Opens on the first of the marks whose control is on the page; stays closed where none is. */
export function begin(
  marks: readonly TourMark[],
  onPage: (target: string) => boolean,
): TourState {
  const found = marks.filter((mark) => onPage(mark.target)).slice(0, MOST_MARKS);
  return found.length > 0 ? { marks: found, at: 0 } : CLOSED;
}

export const isOpen = (state: TourState): boolean => state.at !== null;
export const markOf = (state: TourState): TourMark | null =>
  state.at === null ? null : (state.marks[state.at] ?? null);
export const isFirst = (state: TourState): boolean => state.at === 0;
export const isLast = (state: TourState): boolean =>
  state.at !== null && state.at === state.marks.length - 1;

/** On to the next mark; past the last one the walkthrough closes. */
export function next(state: TourState): TourState {
  if (state.at === null) {
    return state;
  }
  return isLast(state) ? CLOSED : { ...state, at: state.at + 1 };
}

/** Back one mark; the first stays where it is. */
export function back(state: TourState): TourState {
  return state.at === null || state.at === 0
    ? state
    : { ...state, at: state.at - 1 };
}

export const skip = (): TourState => CLOSED;

/** "2 of 4", said beside the label. */
export function countOf(state: TourState): string {
  return state.at === null ? '' : `${state.at + 1} of ${state.marks.length}`;
}

/**
 * Whether a walkthrough opens by itself: once per person on a device, and
 * never where guides are switched off.
 */
export function opensUnasked(
  name: string,
  shown: readonly string[],
  quiet: boolean,
): boolean {
  return !quiet && !shown.includes(name);
}

export interface Box {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

const area = (a: Box, b: Box): number => {
  const wide = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
  const high = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
  return wide > 0 && high > 0 ? wide * high : 0;
};

export type BubbleSide = 'under' | 'over' | 'right' | 'left';

/**
 * Where the label stands so that it never covers the control it points at
 * and covers as little as it can of what stands round it: under the control,
 * over it, or beside it, whichever lies on the least of the page's other
 * controls and headings. Kept inside the window. Where no side has room the
 * label goes to whichever end of the window is farther from the control.
 */
export function placeBubble(
  target: Box,
  bubble: { readonly width: number; readonly height: number },
  window: { readonly width: number; readonly height: number },
  avoid: readonly Box[] = [],
  gap = 12,
  edge = 8,
): { readonly top: number; readonly left: number; readonly side: BubbleSide } {
  const within = (value: number, size: number, room: number): number =>
    Math.min(Math.max(edge, value), Math.max(edge, room - edge - size));
  const centred = within(
    target.left + target.width / 2 - bubble.width / 2,
    bubble.width,
    window.width,
  );
  const level = within(target.top, bubble.height, window.height);
  const sides: readonly { side: BubbleSide; top: number; left: number }[] = [
    { side: 'under', top: target.top + target.height + gap, left: centred },
    { side: 'over', top: target.top - gap - bubble.height, left: centred },
    { side: 'right', top: level, left: target.left + target.width + gap },
    { side: 'left', top: level, left: target.left - gap - bubble.width },
  ];
  const fits = sides.filter(
    ({ top, left }) =>
      top >= edge &&
      left >= edge &&
      top + bubble.height <= window.height - edge &&
      left + bubble.width <= window.width - edge,
  );
  if (fits.length === 0) {
    // No room on any side: the end of the window farther from the control.
    const under = target.top + target.height / 2 < window.height / 2;
    return {
      side: under ? 'under' : 'over',
      top: within(under ? window.height : 0, bubble.height, window.height),
      left: centred,
    };
  }
  let best = fits[0];
  let least = Infinity;
  for (const each of fits) {
    const box = { ...each, ...bubble };
    const covered = avoid.reduce((sum, other) => sum + area(box, other), 0);
    if (covered < least) {
      best = each;
      least = covered;
    }
  }
  return best;
}

/**
 * On a phone the label is a bar docked at the foot of the window, above the
 * tab bar, and the control is brought to the top of the page above it. A
 * control that cannot be brought clear of the foot sends the bar to the head.
 */
export function dockAt(
  target: Box,
  window: { readonly height: number },
  footRoom: number,
  headRoom: number,
): 'foot' | 'head' {
  const footTop = window.height - footRoom;
  const clearOfFoot = target.top + target.height <= footTop;
  const clearOfHead = target.top >= headRoom;
  return clearOfFoot || !clearOfHead ? 'foot' : 'head';
}
