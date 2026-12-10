// The Instrument look's tick colours. A tick stands for one form or one point of a scale; its tone says whose it
// is. Every value is a token, so the dark side of the look swaps with it.

/** Whose tick it is: a rater group, the accent, or a plain ink mark (the brand dial). */
export type TickTone =
  | 'self'
  | 'manager'
  | 'peer'
  | 'report'
  | 'accent'
  | 'mark';

/** The colour of a tick that is done, by tone. */
export const TICK_COLOUR: Readonly<Record<TickTone, string>> = {
  self: 'var(--group-self)',
  manager: 'var(--royal)',
  peer: 'var(--group-peer)',
  report: 'var(--group-report)',
  accent: 'var(--royal)',
  mark: 'var(--ink-2)',
};

/** The colour of a tick not yet done: the sunk paper, under every tone. */
export const TICK_REST = 'var(--paper-sunk-2)';

/** The colour of a tick saved but not yet submitted, and of the dial's needle. */
export const TICK_SAVED = 'var(--amber)';
