import { Injectable, inject } from '@angular/core';
import type { NoContent } from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../api/api-client.service';
import type { AuthProvider } from '../auth-provider';
import { GoogleSignInFormComponent } from './google-sign-in-form.component';

/**
 * Sign-in for the platform: a Google account, and nothing else. Orbit keeps
 * no password, so there is none to change. Signing out is asked of the
 * backend like any other operation; the session's keeper ends it with the
 * sign-in server and forgets it in this tab.
 */
@Injectable({ providedIn: 'root' })
export class GoogleAuthProvider implements AuthProvider {
  private readonly api = inject(ApiClientService);

  readonly signInForm = GoogleSignInFormComponent;
  readonly changePasswordForm = null;

  signOut(): Observable<NoContent> {
    return this.api.post<NoContent>('/auth/sign-out', null);
  }
}
