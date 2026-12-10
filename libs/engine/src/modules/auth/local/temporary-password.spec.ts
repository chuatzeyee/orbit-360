import { passwordFault } from './password-policy';
import { generateTemporaryPassword } from './temporary-password';

describe('temporary passwords', () => {
  const group = '[abcdefghjkmnpqrstuvwxyz23456789]{5}';
  const form = new RegExp(`^${group}(-${group}){3}$`);

  it('a thousand each have twenty drawn characters in four groups, meet the rules and differ', () => {
    const generated = Array.from({ length: 1000 }, () =>
      generateTemporaryPassword('aisha.redfern'),
    );

    for (const password of generated) {
      expect(password).toMatch(form);
      expect(passwordFault(password, 'aisha.redfern')).toBeNull();
    }
    expect(new Set(generated).size).toBe(1000);
  });

  it('never contains the username, however short the username is', () => {
    const generated = Array.from({ length: 500 }, () =>
      generateTemporaryPassword('ab2'),
    );

    expect(generated.filter((password) => password.includes('ab2'))).toEqual(
      [],
    );
  });
});
