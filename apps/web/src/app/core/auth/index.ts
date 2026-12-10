// The public entry of core/auth: the only file the rest of the web client imports from
// this folder. Nothing outside it knows which sign-in provider is in use, or how the
// signed-in state travels between the browser and the server.

import type { Provider } from '@angular/core';
import { AUTH_PROVIDERS } from './auth-provider';
import { LocalAuthProvider } from './local/local-auth.provider';

export { SessionEndedDialogComponent } from './session-ended-dialog.component';
export {
  minimumRole,
  roleAtLeast,
  sessionKnown,
  signedIn,
  signedOutOnly,
  toFirstPage,
  withMinimumRole,
} from './session.guards';
export { sessionInterceptor } from './session.interceptor';
export { SessionService, type SessionState } from './session.service';
export { CHANGE_PASSWORD_PATH, SIGN_IN_PATH } from './return-address';
export {
  COULD_NOT_CHECK,
  NO_ACCESS,
  SIGNED_OUT,
  SIGN_IN,
  SIGN_IN_AGAIN,
} from './words';

/** The sign-in providers this build holds, for `app.config.ts`. There is one. */
export function provideAuth(): Provider[] {
  return [{ provide: AUTH_PROVIDERS, useValue: { LOCAL: LocalAuthProvider } }];
}

// The two pages, each loaded only when its address is opened.
export const signInPage = () =>
  import('./pages/sign-in.page').then((m) => m.SignInPage);
export const changePasswordPage = () =>
  import('./pages/change-password.page').then((m) => m.ChangePasswordPage);
