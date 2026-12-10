import { HttpErrorResponse } from '@angular/common/http';
import type {
  ErrorCode,
  PublicConfiguration,
  SignedInPerson,
  UserId,
} from '@orbit360/contract';
import { ERROR_STATUS } from '@orbit360/contract';

// What the specs of core/auth and core/layout share. Test sources only.

/** A signed-in person as the contract sends one. */
export function aPerson(extra: Partial<SignedInPerson> = {}): SignedInPerson {
  return {
    id: 'u-1' as UserId,
    username: 'kolbyjw',
    displayName: 'Kolby Jay Webb',
    email: 'kolby.jay.webb@orbit360.test',
    jobTitle: 'Senior Engineer',
    role: 'STAFF',
    passwordIsTemporary: false,
    ...extra,
  };
}

export const LOCAL_CONFIGURATION: PublicConfiguration = {
  signInProvider: 'LOCAL',
  environment: 'test',
  supportContact: null,
};

/** A refusal as the API sends it and the framework hands it over. */
export function refused(code: ErrorCode, details?: unknown): HttpErrorResponse {
  return new HttpErrorResponse({
    status: ERROR_STATUS[code],
    error: {
      data: null,
      error: { code, message: 'A sentence from the server.', details },
      meta: { requestId: 'req-1', timestamp: '2026-11-26T00:00:00.000Z' },
    },
  });
}

/** A call that had no answer at all. */
export const NO_ANSWER = new HttpErrorResponse({ status: 0 });

/** The first element that matches, or a failure that names what was missing. */
export function found<T extends Element>(
  root: ParentNode,
  selector: string,
): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`nothing matches ${selector}`);
  }
  return element;
}
