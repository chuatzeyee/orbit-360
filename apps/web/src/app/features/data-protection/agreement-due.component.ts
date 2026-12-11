import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/ui';
import { DataProtectionApi } from './data-protection.api';

/**
 * A way to the agreement, drawn only where the organisation has yet to
 * accept the version in force: until then the server refuses new people and
 * new cycles. Silent where it cannot be read.
 */
@Component({
  selector: 'app-agreement-due',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    @if (due()) {
      <a class="pill t-rose" routerLink="/data-protection" data-testid="agreement-due"
        ><app-icon name="warning" [size]="14" />Agreement to accept</a
      >
    }
  `,
  styles: `
    :host:not(:empty) {
      display: block;
      margin-bottom: var(--space-3);
    }
    a {
      text-decoration: none;
    }
  `,
})
export class AgreementDueComponent {
  protected readonly due = signal(false);

  constructor() {
    inject(DataProtectionApi)
      .read()
      .subscribe({
        next: ({ needsAgreement }) => this.due.set(needsAgreement),
        error: () => this.due.set(false),
      });
  }
}
