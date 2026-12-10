import type { BlockStand, PageAlign } from '@orbit360/contract';
import type { PlacementName } from './canvas/grid-moves';

// The words of placing things: where a block stands on its page, where a
// page's content sits, and what the canvas says of its own size. Label
// lines, with no full stop; sentences, with one.

export const PLACEMENT_WORDS: Readonly<Record<PlacementName, string>> = {
  FULL: 'Full width',
  LEFT_HALF: 'Left half',
  RIGHT_HALF: 'Right half',
  LEFT_THIRD: 'Left third',
  MIDDLE_THIRD: 'Middle third',
  RIGHT_THIRD: 'Right third',
};

export const STANDS: Readonly<Record<BlockStand, string>> = {
  TOP: 'Top of its row',
  MIDDLE: 'Middle of its row',
  BOTTOM: 'Bottom of its row',
  FOOT: 'Foot of the page',
};

/** What each place up and down does, in a sentence under the control. */
export const STAND_HINTS: Readonly<Record<BlockStand | 'AUTO', string>> = {
  AUTO: 'The page decides by what the block is.',
  TOP: 'Level with the top of the block beside it.',
  MIDDLE: 'Half way down the block beside it.',
  BOTTOM: 'Level with the foot of the block beside it.',
  FOOT: 'Pinned to the foot of the page, with every block after it.',
};

/** What each anchor of a page does, in a sentence under the control. */
export const ALIGN_HINTS: Readonly<Record<PageAlign, string>> = {
  TOP: 'Content starts at the top, with the smaller title. For pages of figures.',
  CENTRE: 'Content sits in the middle of the screen. For a cover or a closing page.',
  STORY: 'Content starts at the top with the large title and room under it. For pages that tell one thing.',
};

export const PLACE_WORDS = {
  place: 'Place',
  stand: 'Stands at',
  auto: 'As the page decides',
  narrowFirst: 'It fills the page already. Narrow it first, or choose a half or a third',
  fold: 'Below the first screen',
  foldNote: (screens: string): string =>
    `${screens} screens long`,
  split: 'Move what is below to a new page',
  splitDone: 'What was below the first screen is on a new page',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit',
  actual: '100%',
  wider: 'Hide the side panels',
  narrower: 'Show the side panels',
  motionOff: 'Motion is off on this device, so entrances are drawn at rest',
} as const;
