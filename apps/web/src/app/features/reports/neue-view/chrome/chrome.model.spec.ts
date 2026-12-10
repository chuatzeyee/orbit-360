import { deckOf } from '../deck/deck-of';
import { NEUE_REPORTS } from '../testing/neue-reports';
import { chromeView } from './chrome.model';

const DECK = deckOf(NEUE_REPORTS.full);
const AT_REST = { was: -1, playing: false, hasMore: false, reduced: false };
const view = (scene: string, over: Partial<typeof AT_REST> = {}) =>
  chromeView(DECK, scene, { ...AT_REST, ...over });

describe('the state of the chrome', () => {
  it('reads the cover as the first of the pages, with no way back and the next page ahead', () => {
    expect(view('cover')).toEqual({
      deck: DECK,
      scene: 'cover',
      field: 'paper',
      vars: null,
      page: 1,
      of: 15,
      chapter: 0,
      now: 0,
      was: -1,
      back: null,
      forward: { to: 'how-to-read', label: 'How to read this', restart: false },
      canPlay: true,
      playing: false,
      hasMore: false,
    });
  });

  it('names Back and forward by their destinations, in their short names', () => {
    expect(view('section-2').back).toEqual({
      to: 'section-1',
      label: 'Communication',
    });
    expect(view('standouts').forward).toEqual({
      to: 'comments-1',
      label: DECK.entries[9].short,
      restart: false,
    });
    expect(DECK.entries[9].short.length).toBeLessThanOrEqual(28);
  });

  it('goes forward from the last page to the first, as Restart', () => {
    const last = view('closing');
    expect(last.forward).toEqual({
      to: 'cover',
      label: 'Restart',
      restart: true,
    });
    expect(last.page).toBe(15);
    expect(last.chapter).toBe(DECK.chapters.length - 1);
  });

  it('offers Play on a page that holds, unless motion is reduced', () => {
    expect(view('cover').canPlay).toBe(true);
    expect(view('cover', { reduced: true }).canPlay).toBe(false);
    expect(view('section-1').canPlay).toBe(true);
    expect(view('comments-5').canPlay).toBe(true);
    // The story ends on the last page: there is nothing left to play.
    expect(view('closing').canPlay).toBe(false);
  });

  it('carries the page left, whether the story plays and whether more lies below', () => {
    expect(
      view('overall', { was: 1, playing: true, hasMore: true }),
    ).toMatchObject({ was: 1, playing: true, hasMore: true });
  });

  it('gives every page the field of its entry and a place in the deck', () => {
    for (const entry of DECK.entries) {
      const { field, vars, page, now, forward } = view(entry.key);
      expect(vars).toBe(entry.vars);
      expect(page).toBe(entry.index + 1);
      expect(now).toBe(entry.index);
      expect(field).toBe(entry.field);
      expect(DECK.entries.some((other) => other.key === forward.to)).toBe(true);
    }
  });

  it('stands on the first page for a key the deck does not hold', () => {
    expect(view('nowhere').scene).toBe('cover');
  });

  it('draws another deck for another report', () => {
    const small = deckOf(NEUE_REPORTS.nothingToShow);
    const shown = chromeView(small, 'how-to-read', AT_REST);
    expect(shown.of).toBe(3);
    expect(shown.forward).toEqual({
      to: 'closing',
      label: 'Closing',
      restart: false,
    });
  });
});
