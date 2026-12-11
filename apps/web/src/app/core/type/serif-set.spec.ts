import {
  SERIF_CHARACTERS,
  curlQuotes,
  hasStraightQuotes,
  serifHolds,
} from './serif-set';

describe('what the serif holds', () => {
  it('holds sixty-nine drawn characters, which with the space are the seventy of its files', () => {
    expect(new Set(SERIF_CHARACTERS).size).toBe(69);
  });

  it('holds a plain title, its figures and its curly quotation marks', () => {
    expect(serifHolds('Feedback, all the way round')).toBe(true);
    expect(serifHolds('Autumn feedback round 2026')).toBe(true);
    expect(serifHolds('4.3')).toBe(true);
    expect(serifHolds('“Well-made”, O’Brien')).toBe(true);
    expect(serifHolds('')).toBe(true);
    expect(serifHolds('Two\u00a0words\nand a line')).toBe(true);
  });

  it('does not hold an accent, another script or other punctuation', () => {
    for (const text of [
      'José',
      '王小明',
      'What next?',
      'R&D',
      'Sales: north',
      '62%',
      "O'Brien",
      'Ops (EMEA)',
      'a/b',
      '1+1',
      'A – B',
    ]) {
      expect(serifHolds(text)).toBe(false);
    }
  });
});

describe('curly quotation marks', () => {
  it('gives back text that has no straight mark as it is', () => {
    const text = 'Nothing to change';
    expect(curlQuotes(text)).toBe(text);
    expect(hasStraightQuotes(text)).toBe(false);
  });

  it('makes an apostrophe of a mark inside or after a word', () => {
    expect(curlQuotes("O'Brien")).toBe('O’Brien');
    expect(curlQuotes("the managers' view")).toBe('the managers’ view');
  });

  it('opens at the start, after a space and after a bracket, and closes elsewhere', () => {
    expect(curlQuotes('"Quiet" strengths')).toBe('“Quiet” strengths');
    expect(curlQuotes("the 'north' team")).toBe('the ‘north’ team');
    expect(curlQuotes('("north")')).toBe('(“north”)');
    expect(curlQuotes('"\'Nested\' marks"')).toBe('“‘Nested’ marks”');
  });

  it('leaves text the serif can then draw', () => {
    expect(serifHolds(curlQuotes('"Quiet" strengths, O\'Brien'))).toBe(true);
  });
});
