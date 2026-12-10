import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from '@orbit360/contract';

/**
 * A username: 3 to 64 characters from the 26
 * letters of the basic Latin alphabet in either case, digits, full stop,
 * hyphen and underscore. It is compared without regard to letter case by the
 * column's collation, and is fixed when the account is created.
 */
export const USERNAME_PATTERN = new RegExp(
  `^[A-Za-z0-9._-]{${USERNAME_MIN_LENGTH},${USERNAME_MAX_LENGTH}}$`,
);

export const USERNAME_RULE = `Use ${USERNAME_MIN_LENGTH} to ${USERNAME_MAX_LENGTH} letters, digits, full stops, hyphens or underscores.`;

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username);
}
