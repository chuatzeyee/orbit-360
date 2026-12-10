import { countWords, wordCountText } from './word-count';

describe('word count', () => {
  it('counts words between spaces and line breaks', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   \n ')).toBe(0);
    expect(countWords('Listens')).toBe(1);
    expect(countWords('  Listens to   other\nviews ')).toBe(4);
    expect(countWords("Wynn Lowe's e-mail was well-judged.")).toBe(5);
  });

  it('reads "Nothing written yet", "1 word" or "64 words"', () => {
    expect(wordCountText('')).toBe('Nothing written yet');
    expect(wordCountText('Thorough')).toBe('1 word');
    expect(wordCountText(Array.from({ length: 64 }, () => 'word').join(' '))).toBe('64 words');
  });
});
