import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FRESH_LOAD } from '../core/auth';
import { WORKSPACES_PATH } from '../core/platform/after-sign-in';
import {
  PlatformSessionStore,
  callAccount,
} from '../core/platform/platform-session.store';
import { chooseWorkspace } from '../core/platform/workspace.choose';
import {
  FieldComponent,
  FieldControlDirective,
  IconComponent,
  SkeletonComponent,
} from '../shared/ui';
import { AccountFrameComponent } from './account-frame.component';
import { WORKSPACE_HOLDS, cannotCreate } from './words';

const NAME_LIMIT = 80;

/**
 * Creating a workspace: its name, what a free one holds, and agreement to
 * Orbit's terms. Whoever creates it is its first super administrator. An
 * account that may not create one is told why in a sentence and offered no
 * form; a refusal of the name is said beside the field.
 */
@Component({
  selector: 'app-new-workspace-page',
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
      heading="Create a workspace"
      icon="add"
      lede="A workspace is one organisation in Orbit. You will be its first administrator."
      [address]="session()?.email ?? null"
    >
      @if (session(); as session) {
        @if (session.canCreateWorkspace) {
          <form class="form" novalidate (submit)="create($event)">
            <app-field
              label="Workspace name"
              [hint]="holds"
              [error]="nameError()"
            >
              <input
                appFieldControl
                name="workspace-name"
                autocomplete="organization"
                [attr.maxlength]="limit"
                [value]="name()"
                (input)="typed($event)"
              />
            </app-field>
            <div>
              <label class="check" [class.invalid]="!!agreeError()">
                <input
                  type="checkbox"
                  name="agree"
                  [checked]="agreed()"
                  (change)="ticked($event)"
                />
                <span
                  >I agree to the
                  <a routerLink="/platform/terms" target="_blank"
                    >Orbit terms</a
                  ></span
                >
              </label>
              @if (agreeError()) {
                <p class="field-error" role="alert">
                  <app-icon name="warning" [size]="16" />{{ agreeError() }}
                </p>
              }
            </div>
            <div class="actions">
              <button
                type="submit"
                class="btn primary"
                [attr.aria-busy]="busy() ? 'true' : null"
                [disabled]="busy()"
              >
                Create workspace
              </button>
              <a class="quiet-link" [routerLink]="workspacesPath">Back</a>
            </div>
          </form>
        } @else {
          <p class="reason" role="status">
            <app-icon name="info" [size]="18" />
            <span>{{ whyNot() }}</span>
          </p>
          <div class="actions">
            <a class="btn secondary" [routerLink]="workspacesPath"
              >Your workspaces</a
            >
          </div>
        }
      } @else if (failed()) {
        <div class="alert" role="alert">
          <app-icon name="warning" />
          <div>
            <p class="alert-title">Orbit could not be reached</p>
            <p>Try again in a moment.</p>
            <button type="button" class="btn secondary sm" (click)="load()">
              Try again
            </button>
          </div>
        </div>
      } @else {
        <app-skeleton label="Checking your account" [lines]="3" />
      }
    </app-account-frame>
  `,
  styleUrl: './account-pages.scss',
  styles: `
    .form {
      display: grid;
      gap: var(--space-5);
    }
    .check a {
      color: inherit;
    }
    .field-error {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: var(--space-2) 0 0;
    }
  `,
})
export class NewWorkspacePage {
  private readonly store = inject(PlatformSessionStore);
  private readonly freshLoad = inject(FRESH_LOAD);

  protected readonly session = this.store.session;
  protected readonly failed = this.store.failed;
  protected readonly holds = WORKSPACE_HOLDS;
  protected readonly limit = NAME_LIMIT;
  protected readonly workspacesPath = WORKSPACES_PATH;

  protected readonly name = signal('');
  protected readonly agreed = signal(false);
  protected readonly busy = signal(false);
  protected readonly nameError = signal('');
  protected readonly agreeError = signal('');
  /** A refusal that is about the account, not the name: it takes the form's place. */
  private readonly refusedFor = signal<string | null>(null);

  protected readonly whyNot = computed(() =>
    cannotCreate(
      this.refusedFor() ?? this.session()?.cannotCreateReason ?? null,
    ),
  );

  constructor() {
    this.load();
  }

  protected load(): void {
    void this.store.load();
  }

  protected typed(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
    this.nameError.set('');
  }

  protected ticked(event: Event): void {
    this.agreed.set((event.target as HTMLInputElement).checked);
    this.agreeError.set('');
  }

  protected async create(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    const name = this.name().trim();
    this.nameError.set(
      name === ''
        ? 'Enter a name for the workspace.'
        : name.length > NAME_LIMIT
          ? `Use ${NAME_LIMIT} characters or fewer.`
          : '',
    );
    this.agreeError.set(
      this.agreed() ? '' : 'Tick the box to agree to the Orbit terms.',
    );
    if (this.nameError() || this.agreeError()) {
      return;
    }
    this.busy.set(true);
    const made = await callAccount((api) => api.createWorkspace(name));
    if (made.ok) {
      chooseWorkspace(made.data);
      this.freshLoad('/');
      return;
    }
    this.busy.set(false);
    const reason = made.platformCode ?? made.code;
    if (
      reason === 'PREVIEW_ONLY' ||
      reason === 'PLATFORM_FULL' ||
      reason === 'QUOTA_EXCEEDED' ||
      reason === 'EMAIL_NOT_VERIFIED' ||
      reason === 'ACCOUNT_BLOCKED'
    ) {
      // The account may not create one after all: said plainly, with no form to try again.
      this.refusedFor.set(reason);
      await this.store.load();
      return;
    }
    this.nameError.set(
      made.code === 'SERVICE_UNAVAILABLE'
        ? 'Orbit could not be reached. Try again in a moment.'
        : made.message || 'The workspace could not be created. Try again.',
    );
  }
}
