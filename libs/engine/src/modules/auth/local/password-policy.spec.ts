import { passwordFault, passwordLength } from './password-policy';

describe('password rules', () => {
  const username = 'aisha.redfern';

  it('eleven characters are too few and 129 too many', () => {
    expect(passwordFault('a'.repeat(11), username)).toBe('TOO_SHORT');
    expect(passwordFault('a'.repeat(12), username)).toBeNull();
    expect(passwordFault('a'.repeat(128), username)).toBeNull();
    expect(passwordFault('a'.repeat(129), username)).toBe('TOO_LONG');
  });

  it('the username in any letter case is refused', () => {
    expect(passwordFault('xx-Aisha.REDFERN-2026', username)).toBe(
      'CONTAINS_USERNAME',
    );
  });

  it('twelve lower-case letters and spaces are accepted', () => {
    expect(passwordFault('quiet rivers', username)).toBeNull();
  });

  it('the password it replaces is refused, in any equivalent Unicode form', () => {
    expect(passwordFault('café au lait 12', username, 'café au lait 12')).toBe(
      'SAME_AS_REPLACED',
    );
    expect(
      passwordFault('quiet rivers 2', username, 'quiet rivers 1'),
    ).toBeNull();
  });

  it('length is counted in characters after NFKC, not in code units', () => {
    expect(passwordLength('\u{1F600}'.repeat(12))).toBe(12);
    expect(passwordLength('é')).toBe(1);
    expect(passwordFault('\u{1F600}'.repeat(12), username)).toBeNull();
  });
});
