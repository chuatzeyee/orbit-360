import { randomInt } from '../../../crypto/random';
import { passwordFault } from './password-policy';

/** Letters and digits that cannot be taken for one another: no i, l, o, 0 or 1. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const GROUPS = 4;
const GROUP_LENGTH = 5;

/**
 * A temporary password: twenty characters drawn from the system's random
 * source, in four groups of five so that they can be read aloud. It meets
 * the password rules, and is drawn again in the unlikely case that it
 * contains the username. Only its verifier is ever stored.
 */
export function generateTemporaryPassword(username: string): string {
  const password = Array.from({ length: GROUPS }, () =>
    Array.from(
      { length: GROUP_LENGTH },
      () => ALPHABET[randomInt(ALPHABET.length)],
    ).join(''),
  ).join('-');
  return passwordFault(password, username) === null
    ? password
    : generateTemporaryPassword(username);
}
