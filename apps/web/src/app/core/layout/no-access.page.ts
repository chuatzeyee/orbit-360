import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { USER_ROLES, type UserRole } from '@orbit360/contract';
import { IconComponent, IllustrationComponent } from '../../shared/ui';
import { NO_ACCESS, SessionService } from '../auth';
import { currentSection, firstPageFor, pageName } from './navigation';
import { SUPPORT_CONTACT } from './support-contact';

const PEOPLE: Readonly<Record<UserRole, string>> = {
  SUPER_ADMIN: 'super administrators',
  HR_ADMIN: 'HR administrators',
  MANAGER: 'managers',
  STAFF: 'staff',
};

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/**
 * Shown in place of a page the signed-in person may not use, at that page's own
 * address and inside the shell: that they do not have access,
 * who does, and a link to their own first page. Nothing of the page asked for is
 * loaded. The route gives the role the page needs.
 */
@Component({
  selector: 'app-no-access',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, IllustrationComponent],
  template: `
    <div class="row">
      <div class="c">
        <section class="card denied" aria-labelledby="no-access-title">
          <app-illustration name="no-access" [size]="132" />
          <h1 class="title" id="no-access-title">{{ heading }}</h1>
          @if (who(); as who) {
            <p class="lede">{{ who }}</p>
          }
          @if (contact(); as contact) {
            <p class="why">
              <app-icon name="shield" [size]="16" />
              <span>To ask for access, contact {{ contact }}.</span>
            </p>
          }
          <a class="btn go" [routerLink]="home()"
            ><app-icon name="back" [size]="18" />Go to {{ homeName() }}</a
          >
        </section>
      </div>
    </div>
  `,
  styles: `
    .c {
      display: grid;
      justify-items: center;
    }

    .denied {
      display: grid;
      justify-items: center;
      gap: var(--space-4);
      width: min(560px, 100%);
      padding: var(--space-8) clamp(20px, 4vw, 48px);
      text-align: center;
      box-shadow: var(--shadow-2);
    }

    .title {
      margin-top: var(--space-2);
    }

    .lede {
      margin: 0;
      color: var(--ink-2);
    }

    .why {
      display: flex;
      gap: var(--space-2);
      max-width: 44ch;
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
      font: var(--type-small);
      color: var(--ink-2);
      text-align: left;
    }

    .why app-icon {
      flex: none;
      margin-top: 2px;
      color: var(--slate-deep);
    }

    .btn {
      margin-top: var(--space-2);
    }

    /* On a phone: a smaller graphic, and the button across the card. */
    @media (max-width: 720px) {
      .denied {
        gap: var(--space-3);
        padding: var(--space-6) var(--space-5);
      }

      app-illustration {
        --ill: 100px !important;
      }

      .btn {
        width: 100%;
        min-height: 44px;
      }
    }
  `,
})
export class NoAccessPage {
  /** The least role that may use the page, from the route's data. */
  readonly minimumRole = input<UserRole>();

  private readonly session = inject(SessionService);
  private readonly supportContact = inject(SUPPORT_CONTACT);

  protected readonly heading = NO_ACCESS;
  protected readonly contact = computed(
    () => this.supportContact()?.trim() || null,
  );

  /** Everyone who holds the role or one above it, the least privileged first. */
  protected readonly who = computed(() => {
    const minimum = this.minimumRole();
    if (!minimum) {
      return '';
    }
    const allowed = USER_ROLES.slice(
      0,
      USER_ROLES.indexOf(minimum) + 1,
    ).reverse();
    return `Only ${list.format(allowed.map((role) => PEOPLE[role]))} can use it.`;
  });

  protected readonly home = computed(() =>
    firstPageFor(this.session.person()?.role ?? null),
  );
  protected readonly homeName = computed(() =>
    pageName(currentSection(this.home())?.label),
  );
}
