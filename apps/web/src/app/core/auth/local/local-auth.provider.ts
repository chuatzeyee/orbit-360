import { Injectable, inject } from '@angular/core';
import type { NoContent } from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../api/api-client.service';
import type { AuthProvider } from '../auth-provider';
import { LocalChangePasswordFormComponent } from './local-change-password-form.component';
import { LocalSignInFormComponent } from './local-sign-in-form.component';

/**
 * Sign-in with a username and a password that the product itself holds.
 * The session is a cookie the server sets and the browser keeps, which no script can
 * read: nothing here stores, reads or sends a credential.
 */
@Injectable({ providedIn: 'root' })
export class LocalAuthProvider implements AuthProvider {
  private readonly api = inject(ApiClientService);

  readonly signInForm = LocalSignInFormComponent;
  readonly changePasswordForm = LocalChangePasswordFormComponent;

  signOut(): Observable<NoContent> {
    return this.api.post<NoContent>('/auth/sign-out', null);
  }
}
