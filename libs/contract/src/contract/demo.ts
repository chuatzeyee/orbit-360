/**
 * Orbit wire contract: the demonstration's own operations.
 *
 * The demonstration has no server and no credential. Everything under the
 * API prefix is answered inside the browser from invented data, and a
 * visitor signs in by choosing one of the invented people. These three
 * operations exist under the `DEMO` sign-in provider and under no other.
 */

import type { NoContent, PersonRef, UserId } from './common';
import type { UserRole } from './enums';

/** The addresses of the demonstration's own operations, under the API prefix. */
export const DEMO_ROUTES = {
  /** `GET`: the invented people a visitor may sign in as. Public. */
  people: '/demo/people',
  /** `POST`: puts every record back as the demonstration began, and signs out. Public. */
  reset: '/demo/reset',
} as const;

/** One invented person a visitor may sign in as. */
export interface DemoPerson extends PersonRef {
  readonly role: UserRole;
  readonly jobTitle: string | null;
  /** The entry written beside the person's name, as its code, or `null` where none is recorded. */
  readonly unit: string | null;
}

/** The `data` of `GET /demo/people`: the active people, administrators first, then by display name. */
export interface DemoPeople {
  readonly items: readonly DemoPerson[];
}

/** Body of `POST /auth/sign-in` under the `DEMO` provider: the person chosen, and nothing else. */
export interface DemoSignInRequest {
  readonly userId: UserId;
}

/** The `data` of `POST /demo/reset`. */
export type DemoResetResult = NoContent;
