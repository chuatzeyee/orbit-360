import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@orbit360/contract';

/** The rules a new password can break. There are no others. */
export type PasswordRule =
  | 'TOO_SHORT'
  | 'TOO_LONG'
  | 'CONTAINS_USERNAME'
  | 'SAME_AS_CURRENT';

/** Each rule, said beside the field as what to do. */
export const PASSWORD_RULE_WORDS: Readonly<Record<PasswordRule, string>> = {
  TOO_SHORT: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
  TOO_LONG: `Use no more than ${PASSWORD_MAX_LENGTH} characters.`,
  CONTAINS_USERNAME: 'Choose a password that does not contain your username.',
  SAME_AS_CURRENT: 'Choose a password different from your current one.',
};

/** The rules in full, shown under the field before anything is typed. */
export const PASSWORD_RULES_HINT = `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters. It cannot contain your username or match your current password. Any characters, spaces included.`;

/**
 * The first rule a new password breaks, or null. Counted and compared as the server
 * does it: after bringing equivalent Unicode forms to one, by character and not
 * by code unit, never trimmed. The server decides; this spares a refused request.
 */
export function brokenRule(
  newPassword: string,
  username: string,
  currentPassword: string,
): PasswordRule | null {
  const password = newPassword.normalize('NFKC');
  const length = Array.from(password).length;
  if (length < PASSWORD_MIN_LENGTH) {
    return 'TOO_SHORT';
  }
  if (length > PASSWORD_MAX_LENGTH) {
    return 'TOO_LONG';
  }
  const name = username.trim().toLowerCase();
  if (name && password.toLowerCase().includes(name)) {
    return 'CONTAINS_USERNAME';
  }
  return password === currentPassword.normalize('NFKC')
    ? 'SAME_AS_CURRENT'
    : null;
}

/** The last sentence of the rules: no kind of character is asked for. */
export const PASSWORD_ANY_CHARACTERS = 'Any characters, spaces included';

/** One rule as a line to tick under the field while a new password is typed. */
export interface PasswordCheck {
  readonly words: string;
  readonly met: boolean;
}

/**
 * The rules as ticks: each met or not by what is typed
 * now. A display of the rules above, never a judgement: the form still names a broken
 * rule only when the person tries to move on, and the server decides.
 */
export function passwordChecks(
  newPassword: string,
  username: string,
  currentPassword: string,
): readonly PasswordCheck[] {
  const password = newPassword.normalize('NFKC');
  const length = Array.from(password).length;
  const name = username.trim().toLowerCase();
  return [
    {
      words: `${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters`,
      met: length >= PASSWORD_MIN_LENGTH && length <= PASSWORD_MAX_LENGTH,
    },
    {
      words: 'Does not contain your username',
      met: length > 0 && !(name && password.toLowerCase().includes(name)),
    },
    {
      words: 'Different from your current password',
      met: length > 0 && password !== currentPassword.normalize('NFKC'),
    },
  ];
}
