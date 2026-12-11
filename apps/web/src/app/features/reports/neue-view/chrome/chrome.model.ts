// The state of the chrome for one page, as a value: where the page stands in the
// deck, which tick it lights, and where Back and forward lead. Pure: the stage builds
// one a page, and draws the chrome that was as the ghost under a move.
import { backOf, entryOf, firstOf, forwardOf } from '../deck/deck-walk';
import type {
  NeueDeck,
  NeueDeckEntry,
  NeueField,
  NeuePageKey,
} from '../deck/deck.types';
import { NEUE_WORDS } from '../neue.words';

export interface ChromeView {
  /** The deck the strip and the Pages menu draw. */
  readonly deck: NeueDeck;
  readonly scene: NeuePageKey;
  readonly field: NeueField;
  /** The colours of the page's field where the design has its own, so that the bars, the fade and the buttons stand on them too. */
  readonly vars: NeueDeckEntry['vars'];
  /** The page, from 1, and how many the deck holds. */
  readonly page: number;
  readonly of: number;
  readonly chapter: number;
  /** The index of the page, from 0: the tick lit as now. */
  readonly now: number;
  /** The index of the page left, for the wave of the ticks; -1 at first. */
  readonly was: number;
  readonly back: { readonly to: NeuePageKey; readonly label: string } | null;
  /** On the last page: Restart, to the first. */
  readonly forward: {
    readonly to: NeuePageKey;
    readonly label: string;
    readonly restart: boolean;
  };
  readonly canPlay: boolean;
  readonly playing: boolean;
  readonly hasMore: boolean;
}

/** What the reader asks of the stage through the chrome. */
export type ChromeAct =
  | {
      readonly kind:
        | 'go'
        | 'back'
        | 'play'
        | 'pages'
        | 'more'
        | 'shut'
        | 'print';
    }
  | { readonly kind: 'page'; readonly key: NeuePageKey };

export function chromeView(
  deck: NeueDeck,
  scene: NeuePageKey,
  state: {
    readonly was: number;
    readonly playing: boolean;
    readonly hasMore: boolean;
    readonly reduced: boolean;
  },
): ChromeView {
  const entry = entryOf(deck, scene);
  const to = (key: NeuePageKey) => ({
    to: key,
    label: entryOf(deck, key).short,
  });
  const back = backOf(deck, entry.key);
  const forward = forwardOf(deck, entry.key);
  return {
    deck,
    scene: entry.key,
    field: entry.field,
    vars: entry.vars,
    page: entry.index + 1,
    of: deck.entries.length,
    chapter: entry.chapter,
    now: entry.index,
    was: state.was,
    back: back ? to(back) : null,
    forward: forward
      ? { ...to(forward), restart: false }
      : { to: firstOf(deck), label: NEUE_WORDS.restart, restart: true },
    canPlay: entry.auto && !state.reduced,
    playing: state.playing,
    hasMore: state.hasMore,
  };
}
