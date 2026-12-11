import type {
  EnvironmentProviders,
  Provider,
  Type,
} from '@angular/core';
import type { SignInProvider } from '@orbit360/contract';
import type { BackendAnswer, BackendRequest } from '../backend/answers';
import type { AuthProvider } from '../auth/auth-provider';

/**
 * What the test-only build adds to the application: a backend that runs
 * inside the browser on made-up records, the way of signing in to it, and its
 * footer tools. The shipped build holds none of it: its door is `null`, and
 * nothing else in the application names what stands behind the door.
 */
export interface FixtureDoor {
  /** Answers one request under the API prefix. */
  answer(asked: BackendRequest): Promise<BackendAnswer>;
  /** The sign-in providers it adds, by the name the public configuration gives. */
  readonly authProviders: Partial<Record<SignInProvider, Type<AuthProvider>>>;
  /** What it provides as the application starts. */
  readonly providers: readonly (Provider | EnvironmentProviders)[];
  /** Drawn in the footer's bottom row. */
  readonly footerTools: Type<unknown>;
}
