import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@orbit360/contract';
import { normalisePassword } from './normalise-password';

/**
 * What a password must be: 12 to 128
 * characters after NFKC, not containing the username in any letter case, and
 * different from the one it replaces. Nothing else: any character, any mix.
 */

export type PasswordFault =
  | 'TOO_SHORT'
  | 'TOO_LONG'
  | 'CONTAINS_USERNAME'
  | 'SAME_AS_REPLACED';

/** What a person is told for each fault, beside the field. */
export const PASSWORD_FAULT_MESSAGES: Readonly<Record<PasswordFault, string>> =
  {
    TOO_SHORT: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
    TOO_LONG: `Use no more than ${PASSWORD_MAX_LENGTH} characters.`,
    CONTAINS_USERNAME: 'The password must not contain your username.',
    SAME_AS_REPLACED:
      'The new password must be different from the current one.',
  };

/** Characters, counted after normalisation and not in code units. */
export function passwordLength(password: string): number {
  return [...normalisePassword(password)].length;
}

/** The first rule a password breaks, or `null` when it breaks none. */
export function passwordFault(
  password: string,
  username: string,
  replaced?: string,
): PasswordFault | null {
  const normalised = normalisePassword(password);
  const length = passwordLength(password);
  if (length < PASSWORD_MIN_LENGTH) {
    return 'TOO_SHORT';
  }
  if (length > PASSWORD_MAX_LENGTH) {
    return 'TOO_LONG';
  }
  if (normalised.toLowerCase().includes(username.toLowerCase())) {
    return 'CONTAINS_USERNAME';
  }
  if (replaced !== undefined && normalised === normalisePassword(replaced)) {
    return 'SAME_AS_REPLACED';
  }
  return null;
}
