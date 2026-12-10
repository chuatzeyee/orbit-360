/**
 * Random numbers from the platform's cryptographic source, which browsers
 * and the test runner both provide as `crypto.getRandomValues`.
 */

const RANGE = 0x1_0000_0000;

/** A whole number from 0 up to, and not including, `bound`, each equally likely. */
export function randomInt(bound: number): number {
  if (!Number.isSafeInteger(bound) || bound < 1 || bound > RANGE) {
    throw new RangeError(`A draw needs a bound from 1 to ${RANGE}.`);
  }
  // Values at or above the largest multiple of the bound are drawn again, so
  // that no remainder is more likely than another.
  const limit = RANGE - (RANGE % bound);
  const word = new Uint32Array(1);
  do {
    crypto.getRandomValues(word);
  } while (word[0] >= limit);
  return word[0] % bound;
}

/** A random identifier in the form of a version 4 UUID. */
export function randomUuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0'));
  return [
    hex.slice(0, 4).join(''),
    hex.slice(4, 6).join(''),
    hex.slice(6, 8).join(''),
    hex.slice(8, 10).join(''),
    hex.slice(10, 16).join(''),
  ].join('-');
}
