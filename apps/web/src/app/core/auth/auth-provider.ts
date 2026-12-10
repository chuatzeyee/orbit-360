import { InjectionToken, type Signal, type Type } from '@angular/core';
import type { SignInProvider } from '@orbit360/contract';
import type { Observable } from 'rxjs';

/**
 * A form a provider draws. The sign-in page and the signed-out dialog frame it without
 * knowing what it holds. It takes one input, `inDialog`: the dialog supplies the button
 * and calls `submit`; on a page the form draws its own. When the server has accepted
 * it, the form hands the person to `SessionService.accept`, and its frame learns of
 * that from the session.
 */
export interface ProviderForm {
  /** Its request is in flight. */
  readonly busy: Signal<boolean>;
  /** Sends the form, as its own button does. */
  submit(): void;
}

/**
 * The way a person signs in. Nothing outside `core/auth` knows which one is
 * in use, and nothing but the provider knows how the signed-in state travels: under the
 * local provider that is a cookie the browser keeps and no script can read.
 */
export interface AuthProvider {
  /** The form that signs a person in. */
  readonly signInForm: Type<ProviderForm>;
  /** The form that changes a password, or null where the provider keeps none. */
  readonly changePasswordForm: Type<ProviderForm> | null;
  /** Ends the session on the server. */
  signOut(): Observable<unknown>;
}

/**
 * The providers this build holds, by the name the public configuration gives.
 * A name with no entry cannot be used, and the product then says that it could not
 * check the sign-in.
 */
export const AUTH_PROVIDERS = new InjectionToken<
  Partial<Record<SignInProvider, Type<AuthProvider>>>
>('sign-in providers');
