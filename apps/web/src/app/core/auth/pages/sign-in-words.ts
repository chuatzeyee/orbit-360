// The fixed words of the two ways in, written once.

export const WAYS_IN = {
  whose: 'Use the Google account your organisation added',
  soon: 'Google sign-in is not open yet',
  demo: 'Try the demonstration',
  preview:
    'Preview instance. It shares its web address with other sites and has no backups. Do not enter real appraisals.',
} as const;

/** Why a sign-in did not finish, said once on the sign-in page. */
export const SIGN_IN_NOT_FINISHED = {
  google: {
    title: 'Google did not finish the sign-in',
    next: 'Try again.',
  },
  unreachable: {
    title: 'Orbit could not reach its sign-in service',
    next: 'Try again in a moment.',
  },
} as const;

/** What the sign-in page says under its title, by whether this build offers a Google sign-in. */
export const SIGN_IN_LEAD = {
  google: 'Use your Google account, or look round with invented people first.',
  demonstrationOnly:
    'Look round with invented people. Nothing you do leaves this browser.',
} as const;
