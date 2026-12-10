import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { Router } from '@angular/router';
import { IconComponent, IllustrationComponent } from '../../../shared/ui';
import { firstPageFor } from '../../layout/navigation';
import { returnAddress } from '../return-address';
import { SessionService } from '../session.service';

/**
 * The one change-password step, forced or chosen: the frame round the form the
 * provider supplies. Forced, it is the only page a temporary password opens, and once
 * the password is replaced the person goes on to the address they first asked for. Chosen from the account menu, the person stays here and
 * the form tells them it is done.
 */
@Component({
  selector: 'app-change-password-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet, IconComponent, IllustrationComponent],
  template: `
    <div class="row">
      <div class="c">
        <section class="card cp" aria-labelledby="change-password-title">
          <app-illustration
            class="art"
            name="empty-list"
            icon="key"
            tone="royal"
            [size]="120"
          />
          <h1 class="title" id="change-password-title">{{ heading }}</h1>
          <p class="lede">{{ lede }}</p>
          @if (form(); as form) {
            <ng-container *ngComponentOutlet="form" />
          }
          <p class="aside">
            <app-icon name="anonymity" [size]="16" />
            <span>{{ privacy }}</span>
          </p>
        </section>
      </div>
    </div>
  `,
  styles: `
    .c {
      display: grid;
      justify-items: center;
      gap: var(--space-4);
    }

    .cp {
      display: grid;
      gap: var(--space-4);
      width: min(480px, 100%);
      padding: var(--space-7) clamp(20px, 4vw, 40px) clamp(24px, 4vw, 40px);
      box-shadow: var(--shadow-3);
      background:
        radial-gradient(
          120% 60% at 50% 0%,
          var(--royal-wash) 0%,
          transparent 70%
        ),
        var(--paper-raised);
    }

    .art {
      justify-self: center;
    }

    .title {
      text-align: center;
    }

    .lede {
      margin: 0 0 var(--space-2);
      text-align: center;
      font: var(--type-body);
      color: var(--ink-2);
    }

    /* On the card, never on the backdrop. */
    .aside {
      display: flex;
      gap: var(--space-2);
      margin-top: var(--space-1);
      padding-top: var(--space-4);
      border-top: var(--border-hair);
      font: var(--type-small);
      color: var(--ink-2);
    }

    .aside app-icon {
      flex: none;
      margin-top: 2px;
      color: var(--lavender-deep);
    }

    /* On a phone the graphic is smaller, so that the fields and the button come first. */
    @media (max-width: 720px) {
      .cp {
        gap: var(--space-3);
        padding: var(--space-5);
      }

      .art {
        --ill: 84px !important;
      }

      .title {
        font-size: 1.75rem;
      }
    }
  `,
})
export class ChangePasswordPage {
  /** The address the person was going to, from the query. */
  readonly returnTo = input<string>();

  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  // Decided once, as the page opens: the step does not change its words under the person.
  private readonly forced = !!this.session.person()?.passwordIsTemporary;

  protected readonly heading = this.forced
    ? 'Choose a new password'
    : 'Change your password';
  protected readonly lede = this.forced
    ? 'Your password is temporary. Choose a new one to carry on.'
    : 'You will be signed out everywhere else.';
  protected readonly privacy =
    'If you forget it, ask an administrator for a temporary one.';
  protected readonly form = computed(
    () => this.session.provider()?.changePasswordForm ?? null,
  );

  constructor() {
    if (!this.forced) {
      return;
    }
    effect(() => {
      const person = this.session.person();
      if (person && !person.passwordIsTemporary) {
        void this.router.navigateByUrl(
          returnAddress(this.returnTo()) ?? firstPageFor(person.role),
          { replaceUrl: true },
        );
      }
    });
  }
}
