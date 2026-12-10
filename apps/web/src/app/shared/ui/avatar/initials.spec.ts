import { initials } from './initials';

describe('initials', () => {
  it('takes the first letters of the first two parts of the name', () => {
    expect(initials('Tansy Wynn Lowe')).toBe('TW');
    expect(initials('Rajesh Keswick')).toBe('RK');
  });

  it('takes the first two letters of a name of one part', () => {
    expect(initials('Sukarno')).toBe('SU');
  });

  it('skips a leading title, as an earlier decision requires', () => {
    expect(initials('Dr Oda Bea Linden')).toBe('OB');
    expect(initials('Prof. Lev Hale Sorrel')).toBe('LH');
    expect(initials('Mdm Sable Amity')).toBe('SA');
  });

  it('keeps a title that is the whole name', () => {
    expect(initials('Dr')).toBe('DR');
  });

  it('takes the first character of each of the first two parts in another script', () => {
    expect(initials('陈 伟玲')).toBe('陈伟');
    expect(initials('陈伟玲')).toBe('陈伟');
    expect(initials('தமிழ் செல்வன்')).toBe('தசெ');
  });

  it('keeps an accented letter whole', () => {
    expect(initials('Élodie Þórsdóttir')).toBe('ÉÞ');
  });

  it('ignores spacing round and between the parts', () => {
    expect(initials('  Lise   Jo Hurst ')).toBe('LJ');
  });

  it('gives nothing for an empty name', () => {
    expect(initials('')).toBe('');
    expect(initials('   ')).toBe('');
  });
});
