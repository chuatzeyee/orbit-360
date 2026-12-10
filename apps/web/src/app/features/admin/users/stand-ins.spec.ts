import { counted, countWord, outOf } from './stand-ins';

describe('the stand-in words for counts ( will replace them)', () => {
  it('writes a number from one to ten as a word, to open a sentence', () => {
    expect([1, 2, 8, 10].map(countWord)).toEqual([
      'One',
      'Two',
      'Eight',
      'Ten',
    ]);
  });

  it('keeps a figure for nought and for anything above ten', () => {
    expect([0, 11, 154].map(countWord)).toEqual(['0', '11', '154']);
  });

  it('chooses the singular for one and the plural for everything else', () => {
    expect(counted(1, 'person', 'people')).toBe('1 person');
    expect(counted(0, 'person', 'people')).toBe('0 people');
    expect(counted(154, 'person', 'people')).toBe('154 people');
  });

  it('binds "604 of 956" so that it is never broken across two lines', () => {
    expect(outOf(604, 956)).toBe('604\u00a0of\u00a0956');
  });
});
