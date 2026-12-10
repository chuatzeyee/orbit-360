import { NEUE_REPORTS } from '../testing/neue-reports';
import { deckOf } from './deck-of';
import {
  backOf,
  entryOf,
  firstOf,
  forwardOf,
  hasPage,
  indexOf,
  lastOf,
} from './deck-walk';

const DECK = deckOf(NEUE_REPORTS.full);

describe('walking a deck', () => {
  it('knows its first and its last page', () => {
    expect(firstOf(DECK)).toBe('cover');
    expect(lastOf(DECK)).toBe('closing');
  });

  it('steps forward and back by the order of the deck, and stops at either end', () => {
    expect(forwardOf(DECK, 'cover')).toBe('how-to-read');
    expect(backOf(DECK, 'how-to-read')).toBe('cover');
    expect(forwardOf(DECK, 'section-5')).toBe('standouts');
    expect(backOf(DECK, 'cover')).toBeNull();
    expect(forwardOf(DECK, 'closing')).toBeNull();
  });

  it('walks every page once from the first to the last', () => {
    const walked: string[] = [];
    for (
      let key: string | null = firstOf(DECK);
      key;
      key = forwardOf(DECK, key)
    ) {
      walked.push(key);
    }
    expect(walked).toEqual(DECK.entries.map((entry) => entry.key));
  });

  it('reads a key the deck lacks as the first page', () => {
    expect(hasPage(DECK, 'comments-3')).toBe(true);
    expect(hasPage(DECK, 'comments-9')).toBe(false);
    expect(hasPage(DECK, null)).toBe(false);
    expect(entryOf(DECK, 'comments-9').key).toBe('cover');
    expect(indexOf(DECK, 'comments-9')).toBe(0);
    expect(indexOf(DECK, 'standouts')).toBe(8);
  });
});
