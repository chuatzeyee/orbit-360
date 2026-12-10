// The fixed words of sign-in, written once.

/**
 * Every refused sign-in, whatever the reason: the same words, never varied. They are set
 * as an alert's title and its next step, and read together they are the agreed text.
 */
export const SIGN_IN_REFUSED = {
  title:
    'Username or password is incorrect, or the account is temporarily locked.',
  next: 'Try again in a few minutes or ask an administrator.',
} as const;

/** The session has ended while a page was open. */
export const SIGNED_OUT = 'You have been signed out.';
export const SIGN_IN = 'Sign in';
export const SIGN_IN_AGAIN = 'Sign in again';

/** A page the person may not use; one sentence saying who may use it follows. */
export const NO_ACCESS = 'You do not have access to this page.';

/** Who is signed in could not be established. */
export const COULD_NOT_CHECK = 'Could not check your sign-in.';

/** Signing in with a Google account, the platform's one way in. */
export const GOOGLE_WORDS = {
  continue: 'Continue with Google',
  kept: 'Your session has ended. Sign in again to carry on. Answers you saved are kept.',
  unavailable: 'Google sign-in is not available just now. Try again in a moment.',
} as const;
