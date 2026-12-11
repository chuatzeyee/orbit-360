// The fixed words of the front door, written once.

/** What Orbit is, said to whoever arrives: the page's one heading and the sentence under it. */
export const FRONT_DOOR = {
  title: '360 peer review for your organisation',
  lead: 'Orbit is an open source service for 360 peer reviews. Register your organisation, add your people, and each of them signs in with Google',
} as const;

export const WAYS_IN = {
  whose: 'Use the Google account your organisation added',
  register: 'Register an organisation',
  registerWhat:
    'You name it, choose its address and become its first super administrator',
  /** In the subdomain form each place keeps its own sign-in: said once to somebody Orbit sent on from another. */
  onceMoreOrganisation: 'Sign in once more to open this organisation',
  onceMoreAccount: 'Sign in once more to carry on',
  onceMoreWhy: 'Each organisation’s address keeps its own sign-in',
  soon: 'Google sign-in is not open yet',
  soonWhat: 'Signing in and registering an organisation open together',
  preview: 'A preview without backups, not yet for real appraisals',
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
