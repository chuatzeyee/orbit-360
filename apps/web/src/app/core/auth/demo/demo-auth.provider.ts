import { Injectable, inject } from '@angular/core';
import type { NoContent } from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../api/api-client.service';
import type { AuthProvider } from '../auth-provider';
import { DemoSignInFormComponent } from './demo-sign-in-form.component';

/**
 * Sign-in for the demonstration: a visitor chooses one of the invented
 * people. There is no credential of any kind, so there is no password to
 * change; the choice is kept by the demonstration's own backend, in the
 * browser, and nowhere else.
 */
@Injectable({ providedIn: 'root' })
export class DemoAuthProvider implements AuthProvider {
  private readonly api = inject(ApiClientService);

  readonly signInForm = DemoSignInFormComponent;
  readonly changePasswordForm = null;

  signOut(): Observable<NoContent> {
    return this.api.post<NoContent>('/auth/sign-out', null);
  }
}
