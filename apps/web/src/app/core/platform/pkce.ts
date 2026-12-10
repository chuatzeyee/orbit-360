/**
 * Proof Key for Code Exchange (RFC 7636): the tab makes a secret, shows the
 * sign-in server only its digest, and proves it holds the secret when the
 * code comes back. A code is worth nothing to anyone without the secret.
 */
const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';

/** The length of the secret, within the 43 to 128 characters the standard allows. */
export const VERIFIER_LENGTH = 64;

/** A new secret: 64 characters of the unreserved alphabet, from the browser's own random source. */
export function newVerifier(): string {
  // Values of 0 to 197 are three whole rounds of the 66 characters: anything above is drawn again, so no character is favoured.
  const limit = 256 - (256 % ALPHABET.length);
  let verifier = '';
  while (verifier.length < VERIFIER_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(VERIFIER_LENGTH));
    for (const byte of bytes) {
      if (byte < limit && verifier.length < VERIFIER_LENGTH) {
        verifier += ALPHABET[byte % ALPHABET.length];
      }
    }
  }
  return verifier;
}

/** Base64 for an address: no padding, and the two characters an address would escape replaced. */
export function base64url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** What the sign-in server is shown: the SHA-256 digest of the secret. */
export async function challengeOf(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  );
  return base64url(new Uint8Array(digest));
}
