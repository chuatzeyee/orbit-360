import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Invitation } from '../core/backend/platform/platform-api';
import { ORGANISATIONS_PATH } from '../core/platform/after-sign-in';
import { GO_TO_PLACE, HERE } from '../core/tenant/here';
import {
  CALL_ACCOUNT,
  PlatformSessionStore,
  type callAccount,
} from '../core/platform/platform-session.store';
import { ROLE_WORDS, chooseWorkspace } from '../core/platform/workspace.choose';
import { AppDatePipe, IconComponent, SkeletonComponent } from '../shared/ui';
import { AccountFrameComponent } from './account-frame.component';
import { COULD_NOT_REACH } from './words';

/**
 * The invitations of the account: the people an administrator added with
 * this address, each with the organisation's name and its address as plain
 * text, the role offered and who added them. Names are not unique and
 * anybody may register one, so the address is always shown, and it is said
 * once more before anything is joined. A
 * declined invitation is not shown again, unless asked for, and the
 * organisation is never told that it was declined.
 */
@Component({
  selector: 'app-invitations-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AppDatePipe,
    IconComponent,
    SkeletonComponent,
    AccountFrameComponent,
  ],
  template: `
    <app-account-frame
      heading="Invitations"
      icon="mail"
      [lede]="lede()"
      [address]="session()?.email ?? null"
    >
      @if (problem(); as problem) {
        <p class="alert" role="alert">
          <app-icon name="warning" />
          <span>{{ problem }}</span>
        </p>
      }
      @if (items(); as items) {
        @if (waiting().length > 0) {
          <ul class="rows" aria-label="Invitations waiting">
            @for (each of waiting(); track each.id) {
              <li class="entry">
                <div>
                  <p class="name">{{ each.workspaceName }}</p>
                  <p class="what where">{{ addressOf(each) }}</p>
                  <p class="what">As {{ roleWords[each.role] }}</p>
                  <p class="what">
                    @if (each.invitedByEmail) {
                      Added by {{ each.invitedByEmail }},
                    }
                    {{ each.addedAt | appDate }}
                  </p>
                </div>
                @if (asked() === each.id) {
                  <div class="do confirm" data-confirm>
                    <span class="what">
                      Join {{ each.workspaceName }} at {{ addressOf(each) }}?
                    </span>
                    <button
                      type="button"
                      class="btn primary"
                      [disabled]="busy() !== null"
                      [attr.aria-busy]="busy() === each.id ? 'true' : null"
                      (click)="accept(each)"
                    >
                      Join
                    </button>
                    <button
                      type="button"
                      class="btn secondary"
                      [disabled]="busy() !== null"
                      (click)="asked.set(null)"
                    >
                      Not now
                    </button>
                  </div>
                } @else {
                  <div class="do">
                    <button
                      type="button"
                      class="btn primary"
                      [disabled]="busy() !== null"
                      [attr.aria-label]="
                        'Accept the invitation to ' +
                        each.workspaceName +
                        ' at ' +
                        addressOf(each)
                      "
                      (click)="asked.set(each.id)"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      class="btn secondary"
                      [disabled]="busy() !== null"
                      [attr.aria-label]="
                        'Decline the invitation to ' +
                        each.workspaceName +
                        ' at ' +
                        addressOf(each)
                      "
                      (click)="decline(each)"
                    >
                      Decline
                    </button>
                  </div>
                }
              </li>
            }
          </ul>
        } @else {
          <p class="reason" role="status">
            <app-icon name="inbox" [size]="18" />
            <span>No invitations waiting</span>
          </p>
        }

        @if (showDeclined() && declined().length > 0) {
          <section aria-labelledby="declined-title" class="declined">
            <h2 class="overline" id="declined-title">Declined</h2>
            <ul class="rows">
              @for (each of declined(); track each.id) {
                <li class="entry">
                  <div>
                    <p class="name">{{ each.workspaceName }}</p>
                    <p class="what where">{{ addressOf(each) }}</p>
                    <p class="what">As {{ roleWords[each.role] }}</p>
                  </div>
                  <div class="do">
                    <button
                      type="button"
                      class="btn secondary"
                      [disabled]="busy() !== null"
                      [attr.aria-label]="
                        'Accept the invitation to ' +
                        each.workspaceName +
                        ' at ' +
                        addressOf(each) +
                        ' after all'
                      "
                      (click)="accept(each)"
                    >
                      Accept after all
                    </button>
                  </div>
                </li>
              }
            </ul>
          </section>
        }

        <div class="actions">
          <a class="btn secondary" [routerLink]="workspacesPath"
            >Your organisations</a
          >
          @if (!showDeclined() && declinedCount() > 0) {
            <button type="button" class="quiet-link" (click)="revealDeclined()">
              Show declined
            </button>
          }
        </div>
      } @else if (failed()) {
        <div class="alert" role="alert">
          <app-icon name="warning" />
          <div>
            <p class="alert-title">{{ unreachable.title }}</p>
            <p>{{ unreachable.next }}</p>
            <button type="button" class="btn secondary sm" (click)="load()">
              Try again
            </button>
          </div>
        </div>
      } @else {
        <app-skeleton label="Loading your invitations" [lines]="3" />
      }
    </app-account-frame>
  `,
  styleUrl: './account-pages.scss',
  styles: `
    .declined {
      display: grid;
      gap: var(--space-3);
    }
    .declined h2 {
      margin: 0;
    }
    .where {
      color: var(--ink-2);
      font-family: var(--font-mono, ui-monospace, monospace);
    }
    .confirm {
      grid-column: 1 / -1;
      align-items: center;
    }
  `,
})
export class InvitationsPage {
  private readonly store = inject(PlatformSessionStore);
  private readonly goToPlace = inject(GO_TO_PLACE);
  private readonly here = inject(HERE);
  private readonly callAccount = inject(CALL_ACCOUNT);

  protected readonly session = this.store.session;
  protected readonly roleWords = ROLE_WORDS;
  protected readonly unreachable = COULD_NOT_REACH;
  protected readonly workspacesPath = ORGANISATIONS_PATH;

  protected readonly items = signal<readonly Invitation[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal<string | null>(null);
  /** The invitation whose Accept was pressed: its address is said once more before it is joined. */
  protected readonly asked = signal<string | null>(null);
  protected readonly problem = signal('');
  protected readonly showDeclined = signal(false);

  protected readonly waiting = computed(() =>
    (this.items() ?? []).filter((each) => !each.declined),
  );
  protected readonly declined = computed(() =>
    (this.items() ?? []).filter((each) => each.declined),
  );
  protected readonly declinedCount = computed(
    () => this.session()?.declinedCount ?? 0,
  );
  protected readonly lede = computed(() => {
    const address = this.session()?.email;
    return address ? `People who entered ${address} as yours` : '';
  });

  constructor() {
    this.load();
  }

  /** The organisation's address without its scheme, as a person would read it out. */
  protected addressOf({ workspaceSlug }: Invitation): string {
    return this.here
      .addressOf(workspaceSlug, '/')
      .replace(/^https?:\/\//, '');
  }

  protected load(): void {
    void this.read();
  }

  protected revealDeclined(): void {
    this.showDeclined.set(true);
    void this.read();
  }

  /** Joins the organisation. When nothing else is waiting, its own address opens at once. */
  protected async accept(invitation: Invitation): Promise<void> {
    if (!(await this.act(invitation, (api) => api.acceptInvitation(invitation.id)))) {
      return;
    }
    const before = new Set(
      (this.session()?.memberships ?? []).map((each) => each.id),
    );
    await this.read();
    const joined = (this.session()?.memberships ?? []).find(
      (each) => !before.has(each.id),
    );
    if (joined && !joined.suspended && this.waiting().length === 0) {
      const { id, name, role, slug } = joined;
      chooseWorkspace({ id, name, role, slug });
      this.goToPlace(slug, '/');
    }
  }

  protected async decline(invitation: Invitation): Promise<void> {
    if (await this.act(invitation, (api) => api.declineInvitation(invitation.id))) {
      await this.read();
    }
  }

  private async act(
    invitation: Invitation,
    call: Parameters<typeof callAccount<unknown>>[0],
  ): Promise<boolean> {
    if (this.busy() !== null) {
      return false;
    }
    this.busy.set(invitation.id);
    this.problem.set('');
    const result = await this.callAccount(call);
    this.busy.set(null);
    this.asked.set(null);
    if (!result.ok) {
      this.problem.set(
        result.code === 'SERVICE_UNAVAILABLE'
          ? 'Orbit could not be reached. Try again in a moment.'
          : result.message || 'That did not work. Try again.',
      );
    }
    return result.ok;
  }

  private async read(): Promise<void> {
    const [session, list] = await Promise.all([
      this.store.load(),
      this.callAccount((api) => api.invitations(this.showDeclined())),
    ]);
    if (session.ok && list.ok) {
      this.items.set(list.data.items);
      this.failed.set(false);
    } else {
      this.failed.set(this.items() === null);
    }
  }
}
