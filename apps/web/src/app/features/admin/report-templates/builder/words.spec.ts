import * as words from './words';

/** Every text of the file, at any depth. */
function textsOf(value: unknown): readonly string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'object' && value !== null) {
    return Object.values(value).flatMap(textsOf);
  }
  return [];
}

const TEXTS = textsOf(words);
/** A sentence of guidance may end in a full stop; a label may not. */
const SENTENCES = new Set<string>([
  words.BUILDER.narrowNext,
  words.BUILDER.withheldFact,
]);

describe('the words of the builder', () => {
  it('holds a good number of them', () => {
    expect(TEXTS.length).toBeGreaterThan(150);
  });

  it('uses no dash as punctuation and no middle dot', () => {
    for (const text of TEXTS) {
      expect(text).not.toMatch(/[–—·•]/);
      expect(text).not.toMatch(/ - /);
    }
  });

  it('ends no label with a full stop', () => {
    for (const text of TEXTS.filter((each) => !SENTENCES.has(each))) {
      expect(text.endsWith('.')).toBe(false);
    }
  });

  it('calls no figure a mean or a score', () => {
    for (const text of TEXTS) {
      expect(text).not.toMatch(/\b(mean|score)\b/i);
    }
  });

  it('counts problems in words', () => {
    expect(words.problemsWords(1)).toBe('1 problem');
    expect(words.problemsWords(3)).toBe('3 problems');
    expect(words.pageWords(1, 5)).toBe('Page 2 of 5');
  });
});
