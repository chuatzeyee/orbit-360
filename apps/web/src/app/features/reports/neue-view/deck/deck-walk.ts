// Walking a deck: the entry of a page, the pages either side, the first and the last.
// Every function takes the deck, since the deck is a value of the report in hand.
import type { NeueDeck, NeueDeckEntry, NeuePageKey } from './deck.types';

/** The first page of a deck: where Neue opens, and where an unknown key leads. */
export const firstOf = (deck: NeueDeck): NeuePageKey => deck.entries[0].key;

export const lastOf = (deck: NeueDeck): NeuePageKey =>
  deck.entries[deck.entries.length - 1].key;

/** Whether the deck holds a page of this key. */
export const hasPage = (deck: NeueDeck, key: string | null): boolean =>
  key !== null && deck.entries.some((entry) => entry.key === key);

/** The entry of a page; the first page's where the deck holds no such key. */
export function entryOf(deck: NeueDeck, key: NeuePageKey): NeueDeckEntry {
  return deck.entries.find((entry) => entry.key === key) ?? deck.entries[0];
}

export const indexOf = (deck: NeueDeck, key: NeuePageKey): number =>
  entryOf(deck, key).index;

const stepFrom = (
  deck: NeueDeck,
  key: NeuePageKey,
  by: number,
): NeuePageKey | null => deck.entries[indexOf(deck, key) + by]?.key ?? null;

/** The page after this one; null on the last. */
export const forwardOf = (
  deck: NeueDeck,
  key: NeuePageKey,
): NeuePageKey | null => stepFrom(deck, key, 1);

/** The page before this one; null on the first. */
export const backOf = (deck: NeueDeck, key: NeuePageKey): NeuePageKey | null =>
  stepFrom(deck, key, -1);
