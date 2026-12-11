import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  DEMO_ROUTES,
  USER_ROLES,
  type DemoPeople,
  type DemoPerson,
  type DemoSignInRequest,
  type SignedInPerson,
  type UserId,
  type UserRole,
} from '@orbit360/contract';
import { AvatarComponent } from '../../../shared/ui';
import { ApiClientService } from '../../api/api-client.service';
import type { ProviderForm } from '../auth-provider';
import { type Notice, NoticeComponent, unforeseen } from '../notice.component';
import { refusalOf } from '../refusal';
import { SessionService } from '../session.service';

/** The heading over the people of each role, in the order the roles are listed. */
const ROLE_HEADINGS: Readonly<Record<UserRole, string>> = {
  SUPER_ADMIN: 'Super administrator',
  HR_ADMIN: 'HR administrator',
  MANAGER: 'Managers',
  STAFF: 'Staff',
};

/**
 * The demonstration's sign-in: the invented people, grouped by role, each a
 * button. Choosing one signs in as them. In the signed-out dialog there is
 * nobody to choose: the dialog's button signs the same person in again.
 */
@Component({
  selector: 'app-demo-sign-in-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent, NoticeComponent],
  template: `
    <app-auth-notice [notice]="notice()" />
    @if (!inDialog()) {
      <div class="what-this-is">
        <h2 class="choose">Choose a person to sign in as</h2>
        <p>
          This is a demonstration. Every person and every answer in it is
          invented, and what you change stays in this browser.
        </p>
      </div>
      @for (group of groups(); track group.role) {
        <section class="group" [attr.aria-labelledby]="'demo-' + group.role">
          <h2 class="heading" [id]="'demo-' + group.role">
            {{ group.heading }}
          </h2>
          <ul>
            @for (person of group.people; track person.id) {
              <li>
                <button
                  type="button"
                  class="person"
                  [disabled]="busy()"
                  (click)="signInAs(person.id)"
                >
                  <app-avatar [name]="person.displayName" size="sm" />
                  <span class="name">{{ person.displayName }}</span>
                  <span class="what">{{ describe(person) }}</span>
                </button>
              </li>
            }
          </ul>
        </section>
      }
    }
  `,
  styleUrl: './demo-sign-in-form.component.scss',
})
export class DemoSignInFormComponent implements ProviderForm {
  /** Inside the signed-out dialog, which supplies the button. */
  readonly inDialog = input(false);

  private readonly api = inject(ApiClientService);
  private readonly session = inject(SessionService);
  private readonly people = signal<readonly DemoPerson[]>([]);

  protected readonly notice = signal<Notice | null>(null);
  protected readonly groups = computed(() =>
    USER_ROLES.map((role) => ({
      role,
      heading: ROLE_HEADINGS[role],
      people: this.people().filter((person) => person.role === role),
    })).filter((group) => group.people.length > 0),
  );

  readonly busy = signal(false);

  constructor() {
    this.api.get<DemoPeople>(DEMO_ROUTES.people).subscribe({
      next: ({ items }) => this.people.set(items),
      error: (error: unknown) =>
        this.notice.set(unforeseen('The list of people', refusalOf(error))),
    });
  }

  /** The dialog's button: the person whose session ended carries on. */
  submit(): void {
    const person = this.session.person();
    if (person) {
      this.signInAs(person.id);
    }
  }

  protected describe(person: DemoPerson): string {
    return [person.jobTitle, person.division]
      .filter((part) => !!part)
      .join(', ');
  }

  protected signInAs(userId: UserId): void {
    if (this.busy()) {
      return;
    }
    const request: DemoSignInRequest = { userId };
    this.busy.set(true);
    this.notice.set(null);
    this.api.post<SignedInPerson>('/auth/sign-in', request).subscribe({
      next: (person) => {
        this.busy.set(false);
        this.session.accept(person);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.notice.set(unforeseen('Sign-in', refusalOf(error)));
      },
    });
  }
}
