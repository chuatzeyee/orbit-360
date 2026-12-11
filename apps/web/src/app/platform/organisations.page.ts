import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FRESH_LOAD, SIGN_IN_PATH } from '../core/auth';
import { GO_TO_PLACE, HERE } from '../core/tenant/here';
import type {
  ApiResult,
  Membership,
  PlatformApi,
} from '../core/backend/platform/platform-api';
import {
  INVITATIONS_PATH,
  REGISTER_PATH,
} from '../core/platform/after-sign-in';
import { keeper } from '../core/platform/platform-auth.service';
import {
  PlatformSessionStore,
  callAccount,
} from '../core/platform/platform-session.store';
import {
  ROLE_WORDS,
  chooseWorkspace,
  forgetWorkspace,
} from '../core/platform/workspace.choose';
import { chosenWorkspace } from '../core/platform/workspace.store';
import {
  FieldComponent,
  FieldControlDirective,
  IconComponent,
  SkeletonComponent,
} from '../shared/ui';
import { AccountFrameComponent } from './account-frame.component';
import {
  COULD_NOT_REACH,
  accountDeletionWords,
  cannotCreate,
  refusalWords,
  type AccountAct,
} from './words';

/**
 * The organisations of the account, each by its name, its address and the
 * role held in it. Choosing one loads its own address afresh, so nothing of
 * another organisation stays on the page. A name is always text: no
 * organisation is shown by a picture.
 *
 * It is also where a person takes themselves, or an organisation, out of
 * Orbit: leaving, a copy of everything, deleting the organisation by typing
 * its name, and deleting the account. Each sits folded away under its row.
 */
@Component({
  selector: 'app-organisations-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    FieldComponent,
    FieldControlDirective,
    IconComponent,
    SkeletonComponent,
    AccountFrameComponent,
  ],
  template: `
    <app-account-frame
      heading="Your organisations"
      icon="cycle"
      [address]="session()?.email ?? null"
    >
      @if (session(); as session) {
        @if (waiting() > 0) {
          <a class="waiting" [routerLink]="invitationsPath">
            <app-icon name="mail" [size]="18" />
            {{ waiting() }}
            {{ waiting() === 1 ? 'invitation' : 'invitations' }} waiting
          </a>
        }
        @if (session.memberships.length > 0) {
          <ul class="rows" aria-label="Organisations">
            @for (each of session.memberships; track each.id) {
              <li class="entry">
                <div>
                  <p class="name">{{ each.name }}</p>
                  <p class="what">{{ addressOf(each) }}</p>
                  <p class="what">
                    {{
                      roleWords[each.role] +
                        (each.id === current ? ', open in this tab' : '')
                    }}
                  </p>
                </div>
                <div class="do">
                  @if (each.suspended) {
                    <span class="what">Suspended</span>
                  } @else {
                    <button
                      type="button"
                      class="btn secondary"
                      [attr.aria-label]="'Open ' + each.name"
                      (click)="open(each)"
                    >
                      Open
                    </button>
                  }
                </div>
                <details class="more">
                  <summary>Manage</summary>
                  <div class="care">
                    @if (each.role === 'SUPER_ADMIN') {
                      <div class="actions">
                        <button
                          type="button"
                          class="btn secondary sm"
                          [disabled]="busy()"
                          (click)="copy(each)"
                        >
                          Download a copy
                        </button>
                      </div>
                      @if (saidAt(each.id, 'copy'); as text) {
                        <p class="said" role="alert">
                          <app-icon name="warning" [size]="16" />{{ text }}
                        </p>
                      }
                      <form class="confirm" (submit)="remove($event, each)">
                        <app-field
                          label="Type the organisation’s name to delete it and everything in it"
                        >
                          <input
                            appFieldControl
                            autocomplete="off"
                            [name]="'delete-' + each.id"
                          />
                        </app-field>
                        <div class="actions">
                          <button
                            type="submit"
                            class="btn danger sm"
                            [disabled]="busy()"
                          >
                            Delete organisation
                          </button>
                        </div>
                        @if (saidAt(each.id, 'delete'); as text) {
                          <p class="said" role="alert">
                            <app-icon name="warning" [size]="16" />{{ text }}
                          </p>
                        }
                      </form>
                    }
                    <div class="actions">
                      @if (asked() === each.id) {
                        <span>Leave {{ each.name }}?</span>
                        <button
                          type="button"
                          class="btn danger sm"
                          [disabled]="busy()"
                          (click)="leave(each)"
                        >
                          Leave
                        </button>
                        <button
                          type="button"
                          class="quiet-link"
                          (click)="asked.set(null)"
                        >
                          Keep
                        </button>
                      } @else {
                        <button
                          type="button"
                          class="quiet-link"
                          (click)="asked.set(each.id)"
                        >
                          Leave organisation
                        </button>
                      }
                    </div>
                    @if (saidAt(each.id, 'leave'); as text) {
                      <p class="said" role="alert">
                        <app-icon name="warning" [size]="16" />{{ text }}
                      </p>
                    }
                  </div>
                </details>
              </li>
            }
          </ul>
        } @else {
          <p class="reason">
            <app-icon name="info" [size]="18" />
            <span>You are not in an organisation yet</span>
          </p>
        }
        <div class="actions">
          @if (session.canCreateWorkspace) {
            <a class="btn primary" [routerLink]="newPath">
              <app-icon name="add" [size]="18" />Register an organisation
            </a>
          } @else {
            <p class="reason">
              <app-icon name="info" [size]="18" />
              <span>{{ whyNot() }}</span>
            </p>
          }
        </div>
        <details class="more">
          <summary>Delete your account</summary>
          <div class="care">
            <p>{{ deletion().what }}</p>
            @if (deletion().alsoDeleted; as also) {
              <p class="also">
                <app-icon name="warning" [size]="16" /><span>{{ also }}</span>
              </p>
            }
            <div class="actions">
              @if (asked() === account) {
                <button
                  type="button"
                  class="btn danger sm"
                  [disabled]="busy()"
                  (click)="deleteAccount()"
                >
                  Delete my account
                </button>
                <button
                  type="button"
                  class="quiet-link"
                  (click)="asked.set(null)"
                >
                  Keep
                </button>
              } @else {
                <button
                  type="button"
                  class="quiet-link"
                  (click)="asked.set(account)"
                >
                  Delete account
                </button>
              }
            </div>
            @if (saidAt(account, 'deleteAccount'); as text) {
              <p class="said" role="alert">
                <app-icon name="warning" [size]="16" />{{ text }}
              </p>
            }
          </div>
        </details>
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
        <app-skeleton label="Loading your organisations" [lines]="3" />
      }
    </app-account-frame>
  `,
  styleUrl: './account-pages.scss',
  styles: `
    .more {
      grid-column: 1 / -1;
      color: var(--ink-2);
      font: var(--type-small);
    }
    .more summary {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      cursor: pointer;
      text-decoration: underline;
    }
    .care {
      display: grid;
      gap: var(--space-3);
      padding-top: var(--space-2);
    }
    .care p {
      margin: 0;
    }
    .confirm {
      display: grid;
      gap: var(--space-2);
    }
    .said,
    .also {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
    }
    .said {
      color: var(--rose-deep);
    }
    .said app-icon,
    .also app-icon {
      flex: none;
      margin-top: 2px;
    }
  `,
})
export class OrganisationsPage {
  private readonly store = inject(PlatformSessionStore);
  private readonly freshLoad = inject(FRESH_LOAD);
  private readonly goToPlace = inject(GO_TO_PLACE);
  private readonly here = inject(HERE);

  protected readonly session = this.store.session;
  protected readonly failed = this.store.failed;
  protected readonly roleWords = ROLE_WORDS;
  protected readonly unreachable = COULD_NOT_REACH;
  protected readonly invitationsPath = INVITATIONS_PATH;
  protected readonly newPath = REGISTER_PATH;
  protected readonly current = chosenWorkspace()?.id ?? null;

  protected readonly waiting = computed(
    () =>
      this.session()?.invitations.filter((each) => !each.declined).length ?? 0,
  );
  protected readonly whyNot = computed(() =>
    cannotCreate(this.session()?.cannotCreateReason ?? null),
  );

  constructor() {
    this.load();
  }

  protected load(): void {
    void this.store.load();
  }

  /** Stands for the account itself where a row's id would stand for a workspace. */
  protected readonly account = 'account';
  /** What is being asked about before it is done: an organisation to leave, or the account. */
  protected readonly asked = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** A refusal, said beside the control it is about. */
  protected readonly said = signal<{
    id: string;
    act: AccountAct;
    text: string;
  } | null>(null);
  protected readonly deletion = computed(() =>
    accountDeletionWords(this.session()?.memberships ?? []),
  );

  /** The refusal to say beside this control of this row, if there is one. */
  protected saidAt(id: string, act: AccountAct): string | null {
    const said = this.said();
    return said?.id === id && said.act === act ? said.text : null;
  }

  /** Makes one call, says a refusal beside its control, and answers whether it was done. */
  private async act<T>(
    id: string,
    act: AccountAct,
    call: (api: PlatformApi) => Promise<ApiResult<T>>,
  ): Promise<ApiResult<T>> {
    this.busy.set(true);
    this.said.set(null);
    const result = await callAccount(call);
    this.busy.set(false);
    if (!result.ok) {
      this.said.set({ id, act, text: refusalWords(act, result) });
    }
    return result;
  }

  /** The organisation is gone from this account: it is no longer the tab's, and the list is read again. */
  private gone(id: string): void {
    this.asked.set(null);
    if (id === this.current) {
      forgetWorkspace();
    }
    this.load();
  }

  protected async copy(each: Membership): Promise<void> {
    const result = await this.act(each.id, 'copy', (api) =>
      api.exportWorkspace(each.id),
    );
    if (result.ok) {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(
        new Blob([JSON.stringify(result.data, null, 2)], {
          type: 'application/json',
        }),
      );
      link.download = `${each.name}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
    }
  }

  protected async remove(event: Event, each: Membership): Promise<void> {
    event.preventDefault();
    const typed = String(
      new FormData(event.target as HTMLFormElement).get(`delete-${each.id}`) ??
        '',
    ).trim();
    if (typed !== each.name) {
      this.said.set({
        id: each.id,
        act: 'delete',
        text: 'Type the name exactly as it is shown',
      });
      return;
    }
    if (
      (
        await this.act(each.id, 'delete', (api) =>
          api.deleteWorkspace(each.id, typed),
        )
      ).ok
    ) {
      this.gone(each.id);
    }
  }

  protected async leave(each: Membership): Promise<void> {
    if (
      (await this.act(each.id, 'leave', (api) => api.leaveWorkspace(each.id)))
        .ok
    ) {
      this.gone(each.id);
    }
  }

  protected async deleteAccount(): Promise<void> {
    if (
      (
        await this.act(this.account, 'deleteAccount', (api) =>
          api.deleteMyAccount(),
        )
      ).ok
    ) {
      keeper().leave();
      this.freshLoad(SIGN_IN_PATH);
    }
  }

  /** The organisation's address without its scheme, as a person would read it out. */
  protected addressOf({ slug }: Membership): string {
    return this.here.addressOf(slug, '/').replace(/^https?:\/\//, '');
  }

  protected open({ id, name, role, slug }: Membership): void {
    chooseWorkspace({ id, name, role, slug });
    this.goToPlace(slug, '/');
  }
}
