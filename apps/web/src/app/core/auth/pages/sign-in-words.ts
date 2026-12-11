// The fixed words of the front door, written once.

/** What Orbit is, said to whoever arrives: the page's one heading. */
export const FRONT_DOOR = {
  title: '360 peer review for your organisation',
  /** The plain sheet's link to the whole account of the product, at Orbit's own address. */
  about: 'What Orbit is',
} as const;

export const WAYS_IN = {
  register: 'Register an organisation',
  /** In the subdomain form each place keeps its own sign-in: said once to somebody Orbit sent on from another. */
  onceMoreOrganisation: 'Sign in once more to open this organisation',
  onceMoreAccount: 'Sign in once more to carry on',
  soon: 'Google sign-in is not open yet',
  preview: 'A preview, not yet proven on a real appraisal, with no restore',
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
