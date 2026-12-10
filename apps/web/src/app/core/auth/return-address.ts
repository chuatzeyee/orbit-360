// A stand-in for the product's own origin: an address is resolved against it and must
// stay on it. The name can never be a real host.
const HERE = 'http://orbit360.invalid';

/** The query parameter that carries the address a person was going to. */
export const RETURN_TO = 'returnTo';

export const SIGN_IN_PATH = '/sign-in';
export const CHANGE_PASSWORD_PATH = '/change-password';

/**
 * The address to go to after signing in, or null where the one asked for is not the
 * product's own: it must begin at the root, stay on this origin however
 * a browser would read it, read the same when its answer is read again, and
 * not be the sign-in page itself. Otherwise the sign-in
 * page could be used to send a person to another site.
 */
export function returnAddress(asked: string | null | undefined): string | null {
  // A backslash is read as a slash by a browser: no address of the product has one.
  if (!asked?.startsWith('/') || asked.includes('\\')) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(asked, HERE);
  } catch {
    return null;
  }
  if (url.origin !== HERE || url.pathname === SIGN_IN_PATH) {
    return null;
  }
  // A path that begins with two slashes once read ("/.//host") names another
  // site to whoever reads the answer next: the answer must read as itself.
  if (url.pathname.startsWith('//')) {
    return null;
  }
  return url.pathname + url.search + url.hash;
}
