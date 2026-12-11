import { BLOCK_ENTRANCES, PAGE_TRANSITIONS } from '@orbit360/contract';
import { LANDING_WORDS, MOTION_NAMES, displayLines } from './landing.words';

/** Every string of the page's words, with where it is. */
function strings(value: unknown, path = 'words'): [string, string][] {
  if (typeof value === 'string') {
    return [[path, value]];
  }
  if (typeof value === 'function') {
    return [[path, String((value as (...given: number[]) => string)(3, 3))]];
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, inner]) =>
      strings(inner, `${path}.${key}`),
    );
  }
  return [];
}

// A group's `tone` is the name of its colour for the style sheet, not a word of the page.
const ALL = [
  ...strings(LANDING_WORDS),
  ...strings(MOTION_NAMES, 'motion'),
].filter(([where]) => !where.endsWith('.tone'));
/** The sentences of the page: everything else is a title or a label. */
const SENTENCES = /\.lede$/;

describe('the words of the front door', () => {
  it('sets in the display face only what that face holds: letters, digits, space, comma, hyphen, full stop and curly quotes', () => {
    for (const line of displayLines()) {
      expect(line, line).toMatch(/^[A-Za-z0-9 ,.\-‘’“”]+$/);
    }
  });

  it('has no dash, no middle dot and no straight quote anywhere', () => {
    for (const [where, text] of ALL) {
      expect(text, where).not.toMatch(/[–—·•'"]/);
    }
  });

  it('ends no title and no label with a full stop', () => {
    for (const [where, text] of ALL.filter(([at]) => !SENTENCES.test(at))) {
      expect(text.trimEnd().endsWith('.'), where).toBe(false);
    }
  });

  it('starts every line with a capital or a digit, but for the stand-in address and the unit of a count', () => {
    const lower = ALL.filter(([, text]) => /^[a-z]/.test(text)).map(
      ([where]) => where,
    );
    expect(lower.sort()).toEqual([
      'words.builder.count',
      'words.organisation.address',
    ]);
  });

  it('writes no figure of its own into a sentence but the rules of the product: 360 and a minimum of 3 to 10', () => {
    const digits = ALL.filter(([where]) => !/minimum|answered/.test(where))
      .flatMap(([, text]) => text.match(/\d+/g) ?? [])
      .sort();
    expect(digits).toEqual(['10', '3', '360']);
  });

  it('names every entrance and page turn the builder offers, and no other', () => {
    expect(Object.keys(MOTION_NAMES.entrances)).toEqual(
      BLOCK_ENTRANCES.filter((entrance) => entrance !== 'NONE'),
    );
    expect(Object.keys(MOTION_NAMES.turns)).toEqual([...PAGE_TRANSITIONS]);
  });
});
