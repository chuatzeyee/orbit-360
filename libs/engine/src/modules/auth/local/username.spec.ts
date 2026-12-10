import { isValidUsername } from './username';

describe('username rule', () => {
  it.each(['abc', 'aisha.redfern', 'A-b_c.9', 'x'.repeat(64)])(
    'accepts %s',
    (username) => {
      expect(isValidUsername(username)).toBe(true);
    },
  );

  it.each([
    ['two characters', 'ab'],
    ['65 characters', 'x'.repeat(65)],
    ['a space', 'aisha redfern'],
    ['a space at the end', 'aisha '],
    ['an accented letter', 'renée'],
    ['a letter of another script', 'аisha'],
    ['an at sign', 'aisha@example'],
    ['a line break at the end', 'aisha\n'],
  ])('refuses %s', (_title, username) => {
    expect(isValidUsername(username)).toBe(false);
  });
});
