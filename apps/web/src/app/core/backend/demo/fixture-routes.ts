/**
 * The two operations of the test-only build that no other backend has: the
 * list of people to sign in as, and putting everything back as it began.
 */
export const FIXTURE_ROUTES = [
  { route: 'GET /demo/people', module: 'session' },
  { route: 'POST /demo/reset', module: 'session' },
] as const;
