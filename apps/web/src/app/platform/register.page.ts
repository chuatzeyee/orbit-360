import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  InjectionToken,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  SITE_COMPANY_NAME_MAX,
  SLUG_MAX,
  type ServiceLimits,
  type SlugRefusal,
} from '@orbit360/contract';
import { tenantSlug } from '@orbit360/engine';
import { ORGANISATIONS_PATH } from '../core/platform/after-sign-in';
import {
  CALL_ACCOUNT,
  PlatformSessionStore,
} from '../core/platform/platform-session.store';
import { chooseWorkspace } from '../core/platform/workspace.choose';
import { ServiceLimitsComponent } from '../core/site/service-limits.component';
import { GO_TO_PLACE, HERE } from '../core/tenant/here';
import {
  FieldComponent,
  FieldControlDirective,
  IconComponent,
  SkeletonComponent,
} from '../shared/ui';
import { AccountFrameComponent } from './account-frame.component';
import { SLUG_WORDS, cannotCreate } from './words';

/** How long after the last keystroke the address is asked about, in milliseconds. Replaced in tests. */
export const SLUG_CHECK_PAUSE = new InjectionToken<number>('slug check pause', {
  providedIn: 'root',
  factory: () => 400,
});

/** Where a new organisation's first super administrator lands: the people, to add their own. */
export const FIRST_PAGE_OF_A_NEW_ORGANISATION = '/admin/users';

/** What is known of the address typed: nothing yet, being asked, free, or why it cannot be had. */
type SlugState =
  | { readonly kind: 'empty' | 'checking' | 'free' | 'unchecked' }
  | { readonly kind: 'refused'; readonly reason: SlugRefusal };

/**
 * Registering an organisation: its name, its address, what the free service
 * allows, and agreement to Orbit's terms. Whoever registers it is its first
 * super administrator. The address is suggested from the name until the
 * person writes their own, shown whole as it will be, and asked about after
 * a pause in typing. An account that may not register is told why in a
 * sentence and offered no form; a refusal of the name or the address is said
 * beside its field.
 */
@Component({
  selector: 'app-register-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    FieldComponent,
    FieldControlDirective,
    IconComponent,
    SkeletonComponent,
    AccountFrameComponent,
    ServiceLimitsComponent,
  ],
  template: `
    <app-account-frame
      heading="Register an organisation"
      icon="add"
      lede="You will be its first super administrator, and you add its people"
      [address]="session()?.email ?? null"
    >
      @if (session(); as session) {
        @if (session.canCreateWorkspace && !refusedFor()) {
          <form class="form" novalidate (submit)="register($event)">
            <app-field
              label="Organisation name"
              hint="Shown to everyone in it, in the header and on every page. You can change it later"
              [error]="nameError()"
            >
              <input
                appFieldControl
                name="organisation-name"
                autocomplete="organization"
                [attr.maxlength]="nameLimit"
                [value]="name()"
                (input)="nameTyped($event)"
              />
            </app-field>
            <div class="where">
              <app-field
                label="Address"
                hint="The word in your organisation’s web address. It cannot be changed later"
                [error]="slugError()"
              >
                <input
                  appFieldControl
                  name="organisation-address"
                  autocomplete="off"
                  autocapitalize="none"
                  spellcheck="false"
                  [attr.maxlength]="slugLimit"
                  [value]="slug()"
                  (input)="slugTyped($event)"
                />
              </app-field>
              <p class="whole" aria-live="polite">
                <span class="label">Your organisation will be at</span>
                <span class="url"
                  >{{ preview().before
                  }}<b>{{ preview().slug || 'your-address' }}</b
                  >{{ preview().after }}</span
                >
                @if (slugNote(); as note) {
                  <span class="note" [class.good]="slugState().kind === 'free'">
                    @if (slugState().kind === 'free') {
                      <app-icon name="check" [size]="16" />
                    }
                    {{ note }}
                  </span>
                }
              </p>
            </div>
            @if (signInAgain) {
              <p class="reason">
                <app-icon name="info" [size]="18" />
                <span
                  >Your organisation has a web address of its own, so you will
                  sign in once more when you arrive there</span
                >
              </p>
            }
            <app-service-limits [limits]="limits()" />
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
                Register organisation
              </button>
              <a class="quiet-link" [routerLink]="organisationsPath">Back</a>
            </div>
          </form>
        } @else {
          <p class="reason" role="status">
            <app-icon name="info" [size]="18" />
            <span>{{ whyNot() }}</span>
          </p>
          <div class="actions">
            <a class="btn secondary" [routerLink]="organisationsPath"
              >Your organisations</a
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
    .where {
      display: grid;
      gap: var(--space-3);
    }
    .whole {
      display: grid;
      gap: 2px;
      margin: 0;
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
      font: var(--type-small);
    }
    .whole .label {
      color: var(--ink-3);
    }
    .whole .url {
      color: var(--ink-2);
      overflow-wrap: anywhere;
    }
    .whole .url b {
      color: var(--ink);
      font-weight: 650;
    }
    .whole .note {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      margin-top: var(--space-1);
      color: var(--ink-2);
    }
    .whole .note.good {
      color: var(--mint-deep, var(--ink));
    }
    .check a {
      color: inherit;
      text-decoration: underline;
      text-underline-offset: 2px;
    }
    .field-error {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: var(--space-2) 0 0;
    }
  `,
})
export class RegisterPage {
  private readonly store = inject(PlatformSessionStore);
  private readonly callAccount = inject(CALL_ACCOUNT);
  private readonly goToPlace = inject(GO_TO_PLACE);
  private readonly here = inject(HERE);
  private readonly pause = inject(SLUG_CHECK_PAUSE);

  protected readonly session = this.store.session;
  protected readonly failed = this.store.failed;
  protected readonly nameLimit = SITE_COMPANY_NAME_MAX;
  protected readonly slugLimit = SLUG_MAX;
  protected readonly organisationsPath = ORGANISATIONS_PATH;
  /** With an address on a host of its own, the session does not follow the person there. */
  protected readonly signInAgain = this.here.form.kind === 'subdomain';

  protected readonly name = signal('');
  protected readonly slug = signal('');
  protected readonly agreed = signal(false);
  protected readonly busy = signal(false);
  protected readonly nameError = signal('');
  protected readonly slugError = signal('');
  protected readonly agreeError = signal('');
  protected readonly slugState = signal<SlugState>({ kind: 'empty' });
  protected readonly limits = signal<ServiceLimits | null>(null);
  /** A refusal that is about the account, not what was typed: it takes the form's place. */
  protected readonly refusedFor = signal<string | null>(null);
  /** True once the person has written an address of their own: the name no longer suggests one. */
  private ownSlug = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Rises with every change of the address, so a late answer about an earlier one is dropped. */
  private asked = 0;

  protected readonly whyNot = computed(() =>
    cannotCreate(
      this.refusedFor() ?? this.session()?.cannotCreateReason ?? null,
    ),
  );

  /** The whole address as it will be, round whatever has been typed. */
  protected readonly preview = computed(() => {
    const marker = 'zz-slug-zz';
    const [before, after] = this.here.addressOf(marker, '/').split(marker);
    return { before, slug: this.slug(), after: after ?? '' };
  });

  /** What is said under the address while nothing is wrong with it that the field already says. */
  protected readonly slugNote = computed(() => {
    const state = this.slugState();
    if (this.slugError() || state.kind === 'empty') {
      return '';
    }
    return state.kind === 'refused'
      ? SLUG_WORDS[state.reason]
      : SLUG_WORDS[state.kind];
  });

  constructor() {
    this.load();
    inject(DestroyRef).onDestroy(() => this.stopTimer());
    // The ceilings as the platform has them now; the table shows its own until they arrive.
    void this.callAccount((api) => api.platformStatus()).then((status) => {
      if (status.ok && status.data.limits) {
        this.limits.set(status.data.limits);
      }
    });
  }

  protected load(): void {
    void this.store.load();
  }

  protected nameTyped(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
    this.nameError.set('');
    if (!this.ownSlug) {
      this.setSlug(tenantSlug.suggestSlug(this.name()));
    }
  }

  protected slugTyped(event: Event): void {
    const typed = (event.target as HTMLInputElement).value;
    // Once emptied, the name suggests again.
    this.ownSlug = typed !== '';
    this.setSlug(typed.trim().toLowerCase());
  }

  protected ticked(event: Event): void {
    this.agreed.set((event.target as HTMLInputElement).checked);
    this.agreeError.set('');
  }

  private setSlug(slug: string): void {
    this.slug.set(slug);
    this.slugError.set('');
    this.stopTimer();
    this.asked += 1;
    if (slug === '') {
      this.slugState.set({ kind: 'empty' });
      return;
    }
    const refusal = tenantSlug.checkSlug(slug);
    if (refusal) {
      this.slugState.set({ kind: 'refused', reason: refusal });
      return;
    }
    this.slugState.set({ kind: 'checking' });
    const asked = this.asked;
    this.timer = setTimeout(() => void this.ask(slug, asked), this.pause);
  }

  private async ask(slug: string, asked: number): Promise<void> {
    const answer = await this.callAccount((api) => api.slugAvailable(slug));
    if (asked !== this.asked) {
      return;
    }
    if (!answer.ok) {
      this.slugState.set({ kind: 'unchecked' });
    } else if (answer.data.available) {
      this.slugState.set({ kind: 'free' });
    } else {
      this.slugState.set({
        kind: 'refused',
        reason: answer.data.reason ?? 'TAKEN',
      });
    }
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  protected async register(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    const name = this.name().trim();
    const slug = this.slug();
    const state = this.slugState();
    this.nameError.set(
      name === ''
        ? 'Enter a name for the organisation'
        : name.length > SITE_COMPANY_NAME_MAX
          ? `Use ${SITE_COMPANY_NAME_MAX} characters or fewer`
          : '',
    );
    this.slugError.set(
      slug === ''
        ? 'Choose an address for the organisation'
        : state.kind === 'refused'
          ? SLUG_WORDS[state.reason]
          : '',
    );
    this.agreeError.set(
      this.agreed() ? '' : 'Tick the box to agree to the Orbit terms',
    );
    if (this.nameError() || this.slugError() || this.agreeError()) {
      return;
    }
    this.busy.set(true);
    this.stopTimer();
    const made = await this.callAccount((api) =>
      api.createWorkspace(name, slug),
    );
    if (made.ok) {
      const { id, role } = made.data;
      // The address the database gave is the one gone to, whatever was typed.
      chooseWorkspace({ id, name: made.data.name, role, slug: made.data.slug });
      this.goToPlace(made.data.slug, FIRST_PAGE_OF_A_NEW_ORGANISATION);
      return;
    }
    this.busy.set(false);
    const reason = made.platformCode ?? made.code;
    if (reason === 'SLUG_TAKEN') {
      this.slugState.set({ kind: 'refused', reason: 'TAKEN' });
      this.slugError.set(SLUG_WORDS.TAKEN);
      return;
    }
    if (reason === 'SLUG_NOT_ALLOWED') {
      const why = (made.details as { reason?: unknown } | null)?.reason;
      const refusal: SlugRefusal = why === 'RESERVED' ? 'RESERVED' : 'SHAPE';
      this.slugState.set({ kind: 'refused', reason: refusal });
      this.slugError.set(SLUG_WORDS[refusal]);
      return;
    }
    if (
      reason === 'LISTED_ONLY' ||
      reason === 'PREVIEW_ONLY' ||
      reason === 'PLATFORM_FULL' ||
      reason === 'QUOTA_EXCEEDED' ||
      reason === 'EMAIL_NOT_VERIFIED' ||
      reason === 'ACCOUNT_BLOCKED'
    ) {
      // The account may not register one after all: said plainly, with no form to try again.
      this.refusedFor.set(reason);
      await this.store.load();
      return;
    }
    this.nameError.set(
      made.code === 'SERVICE_UNAVAILABLE'
        ? 'Orbit could not be reached. Try again in a moment'
        : made.message || 'The organisation could not be registered. Try again',
    );
  }
}
