import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@orbit360/contract';
import { PASSWORD_RULE_WORDS, brokenRule } from './password-rules';

const USERNAME = 'kohjw';
const CURRENT = 'the one in use now';

const broken = (password: string) => brokenRule(password, USERNAME, CURRENT);

describe('brokenRule', () => {
  it('refuses 11 characters and accepts 12', () => {
    expect(broken('a'.repeat(PASSWORD_MIN_LENGTH - 1))).toBe('TOO_SHORT');
    expect(broken('a'.repeat(PASSWORD_MIN_LENGTH))).toBeNull();
  });

  it('refuses 129 characters and accepts 128', () => {
    expect(broken('a'.repeat(PASSWORD_MAX_LENGTH + 1))).toBe('TOO_LONG');
    expect(broken('a'.repeat(PASSWORD_MAX_LENGTH))).toBeNull();
  });

  it('refuses a password that contains the username in any letter case', () => {
    expect(broken('winter KohJW walks')).toBe('CONTAINS_USERNAME');
  });

  it('refuses the password it replaces', () => {
    expect(broken(CURRENT)).toBe('SAME_AS_CURRENT');
  });

  it('asks for nothing else: lower-case letters and spaces will do', () => {
    expect(broken('quiet river stones')).toBeNull();
  });

  it('counts and compares after bringing equivalent forms to one', () => {
    // Ten letters, then an e and a combining acute: twelve as typed, eleven once composed.
    expect(broken('abcdefghije\u0301')).toBe('TOO_SHORT');
    // A full-width form of the current password is the same password.
    expect(
      brokenRule('ａｂｃｄｅｆｇｈｉｊｋｌ', USERNAME, 'abcdefghijkl'),
    ).toBe('SAME_AS_CURRENT');
  });

  it('counts a character outside the basic plane once', () => {
    expect(broken('😀'.repeat(PASSWORD_MIN_LENGTH))).toBeNull();
    expect(broken('😀'.repeat(PASSWORD_MIN_LENGTH - 1))).toBe('TOO_SHORT');
  });

  it('judges a person with no username by the other rules', () => {
    expect(brokenRule('quiet river stones', '', CURRENT)).toBeNull();
  });
});

describe('PASSWORD_RULE_WORDS', () => {
  it('names each rule with the limits of the contract', () => {
    expect(PASSWORD_RULE_WORDS.TOO_SHORT).toContain(
      String(PASSWORD_MIN_LENGTH),
    );
    expect(PASSWORD_RULE_WORDS.TOO_LONG).toContain(String(PASSWORD_MAX_LENGTH));
    expect(PASSWORD_RULE_WORDS.CONTAINS_USERNAME).toContain('username');
    expect(PASSWORD_RULE_WORDS.SAME_AS_CURRENT).toContain('different');
  });
});
