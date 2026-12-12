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
  AGREEMENT_VERSIONS,
  OFFICER_EMAIL_MAX,
  OFFICER_NAME_MAX,
  RETENTION_CHOICES,
  RETENTION_DEFAULT,
  SITE_COMPANY_NAME_MAX,
  SLUG_MAX,
  isRetentionMonths,
  type RetentionMonths,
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
  initials,
} from '../shared/ui';
import { AccountFrameComponent } from './account-frame.component';
import {
  LogoPickerComponent,
  type PickedLogo,
} from './logo-picker.component';
import { SLUG_WORDS, cannotCreate } from './words';

/** How long after the last keystroke the address is asked about, in milliseconds. Replaced in tests. */
export const SLUG_CHECK_PAUSE = new InjectionToken<number>('slug check pause', {
  providedIn: 'root',
  factory: () => 400,
});

/** The least an e-mail address must look like; the database decides. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Where a new organisation's first super administrator lands: the people, to add their own. */
export const FIRST_PAGE_OF_A_NEW_ORGANISATION = '/admin/setup';

/** The same place, saying that the logo chosen while registering was not kept. */
export const FIRST_PAGE_WITHOUT_ITS_LOGO =
  '/admin/setup?step=welcome&logo=unsaved';

/** The longest the logo is waited for once the organisation exists, in milliseconds. Replaced in tests. */
export const LOGO_SAVE_LIMIT = new InjectionToken<number>('logo save limit', {
  providedIn: 'root',
  factory: () => 10_000,
});

/** What is known of the address typed: nothing yet, being asked, free, or why it cannot be had. */
type SlugState =
  | { readonly kind: 'empty' | 'checking' | 'free' | 'unchecked' }
  | { readonly kind: 'refused'; readonly reason: SlugRefusal };

/**
 * Registering an organisation: its name, its address, who answers for
 * personal data in it, how long closed cycles are kept, what the free
 * service allows, a declaration that the organisation is in Singapore, and
 * acceptance of Orbit's terms and data processing agreement, which the
 * platform records with the account and the time. Whoever registers it is
 * its first super administrator. The address is suggested from the name until the
 * person writes their own, shown whole as it will be, and asked about after
 * a pause in typing. An account that may not register is told why in a
 * sentence and offered no form; a refusal of the name or the address is said
 * beside its field. A logo can be chosen beside the name. It is held on this
 * page only and saved as soon as the organisation exists; if that fails the
 * organisation is registered all the same, and its set-up says so.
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
    LogoPickerComponent,
  ],
  template: `
    <app-account-frame
      heading="Register an organisation"
      icon="department"
      [address]="session()?.email ?? null"
    >
      @if (session(); as session) {
        @if (session.canCreateWorkspace && !refusedFor()) {
          <form class="form" novalidate (submit)="register($event)">
            <div class="named">
              <div class="lead">
                <app-logo-picker
                  [letters]="letters()"
                  [logo]="logo()?.dataUrl ?? null"
                  [disabled]="busy()"
                  [removable]="true"
                  (picked)="logo.set($event)"
                  (refused)="logoSaid.set($event)"
                />
                <app-field label="Organisation name" [error]="nameError()">
                  <input
                    appFieldControl
                    name="organisation-name"
                    autocomplete="organization"
                    [attr.maxlength]="nameLimit"
                    [value]="name()"
                    (input)="nameTyped($event)"
                  />
                </app-field>
              </div>
              @if (logoSaid(); as said) {
                <p class="field-error" role="alert">
                  <app-icon name="warning" [size]="16" />{{ said }}
                </p>
              }
            </div>
            <div class="where">
              <app-field
                label="Address"
                hint="It cannot be changed later"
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
            <div class="pair">
              <app-field
                label="Data protection officer"
                [error]="officerNameError()"
              >
                <input
                  appFieldControl
                  name="officer-name"
                  autocomplete="off"
                  [attr.maxlength]="officerNameLimit"
                  [value]="officerName()"
                  (input)="officerNameTyped($event)"
                />
              </app-field>
              <app-field label="Officer e-mail" [error]="officerEmailError()">
                <input
                  appFieldControl
                  type="email"
                  name="officer-email"
                  autocomplete="off"
                  autocapitalize="none"
                  spellcheck="false"
                  [attr.maxlength]="officerEmailLimit"
                  [value]="officerEmail()"
                  (input)="officerEmailTyped($event)"
                />
              </app-field>
            </div>
            <app-field label="Keep closed cycles for">
              <select
                appFieldControl
                name="retention"
                (change)="monthsChosen($event)"
              >
                @for (choice of retentionChoices; track choice) {
                  <option [value]="choice" [selected]="choice === months()">
                    {{ choice }} months
                  </option>
                }
              </select>
            </app-field>
            <app-service-limits [limits]="limits()" />
            <div>
              <label class="check" [class.invalid]="!!singaporeError()">
                <input
                  type="checkbox"
                  name="in-singapore"
                  [checked]="inSingapore()"
                  (change)="singaporeTicked($event)"
                />
                <span>This organisation is in Singapore</span>
              </label>
              @if (singaporeError()) {
                <p class="field-error" role="alert">
                  <app-icon name="warning" [size]="16" />{{ singaporeError() }}
                </p>
              }
            </div>
            <div>
              <label class="check" [class.invalid]="!!agreeError()">
                <input
                  type="checkbox"
                  name="agree"
                  [checked]="agreed()"
                  (change)="ticked($event)"
                />
                <span
                  >I accept the
                  <a routerLink="/platform/terms" target="_blank">terms</a>
                  and the
                  <a routerLink="/platform/agreement" target="_blank"
                    >data processing agreement</a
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
    /* The mark stands beside the name it belongs to, level with the field, not its label. */
    .lead {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: end;
      gap: var(--space-4);
      --logo-mark: 72px;
    }
    @media (min-width: 40rem) {
      .lead {
        gap: var(--space-5);
        --logo-mark: 88px;
      }
    }
    .pair {
      display: grid;
      gap: var(--space-5);
    }
    /* Side by side or stacked, the grid's gap is the only space between the two: the
       margin a field takes after another would set the second one lower than the first. */
    .pair > .field + .field {
      margin-top: 0;
    }
    @media (min-width: 40rem) {
      .pair {
        grid-template-columns: 1fr 1fr;
        gap: var(--space-4);
      }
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
  private readonly logoLimit = inject(LOGO_SAVE_LIMIT);

  protected readonly session = this.store.session;
  protected readonly failed = this.store.failed;
  protected readonly nameLimit = SITE_COMPANY_NAME_MAX;
  protected readonly slugLimit = SLUG_MAX;
  protected readonly organisationsPath = ORGANISATIONS_PATH;

  protected readonly name = signal('');
  protected readonly slug = signal('');
  /** The logo chosen, held here until the organisation exists. */
  protected readonly logo = signal<PickedLogo | null>(null);
  protected readonly logoSaid = signal('');
  protected readonly letters = computed(() => initials(this.name().trim()));
  protected readonly officerNameLimit = OFFICER_NAME_MAX;
  protected readonly officerEmailLimit = OFFICER_EMAIL_MAX;
  protected readonly retentionChoices = RETENTION_CHOICES;
  protected readonly officerName = signal('');
  protected readonly officerEmail = signal('');
  protected readonly months = signal<RetentionMonths>(RETENTION_DEFAULT);
  protected readonly inSingapore = signal(false);
  protected readonly agreed = signal(false);
  protected readonly busy = signal(false);
  protected readonly nameError = signal('');
  protected readonly slugError = signal('');
  protected readonly officerNameError = signal('');
  protected readonly officerEmailError = signal('');
  protected readonly singaporeError = signal('');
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
      const usual = status.ok ? status.data.retentionDefault : undefined;
      if (isRetentionMonths(usual)) {
        this.months.set(usual);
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

  protected officerNameTyped(event: Event): void {
    this.officerName.set((event.target as HTMLInputElement).value);
    this.officerNameError.set('');
  }

  protected officerEmailTyped(event: Event): void {
    this.officerEmail.set((event.target as HTMLInputElement).value);
    this.officerEmailError.set('');
  }

  protected monthsChosen(event: Event): void {
    const chosen = Number((event.target as HTMLSelectElement).value);
    if (isRetentionMonths(chosen)) {
      this.months.set(chosen);
    }
  }

  protected singaporeTicked(event: Event): void {
    this.inSingapore.set((event.target as HTMLInputElement).checked);
    this.singaporeError.set('');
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

  /**
   * Saves the logo chosen, now that there is an organisation to have it.
   * False where it was refused, failed or took too long: the organisation is
   * registered whatever happens here, and nothing is tried twice.
   */
  private async keepLogo(workspaceId: string): Promise<boolean> {
    const logo = this.logo();
    if (!logo) {
      return true;
    }
    let late: ReturnType<typeof setTimeout> | undefined;
    const tooLong = new Promise<false>((done) => {
      late = setTimeout(() => done(false), this.logoLimit);
    });
    const saved = this.callAccount((api) =>
      api.saveWorkspaceLogo(workspaceId, logo.base64),
    ).then(
      (answer) => answer.ok,
      () => false,
    );
    try {
      return await Promise.race([saved, tooLong]);
    } finally {
      clearTimeout(late);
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
    const officerName = this.officerName().trim();
    const officerEmail = this.officerEmail().trim();
    this.officerNameError.set(
      officerName === '' ? 'Enter who answers for personal data' : '',
    );
    this.officerEmailError.set(
      EMAIL_SHAPE.test(officerEmail) ? '' : 'Enter an e-mail address',
    );
    this.singaporeError.set(
      this.inSingapore() ? '' : 'Orbit is offered in Singapore only',
    );
    this.agreeError.set(
      this.agreed()
        ? ''
        : 'Tick the box to accept the terms and the agreement',
    );
    if (
      this.nameError() ||
      this.slugError() ||
      this.officerNameError() ||
      this.officerEmailError() ||
      this.singaporeError() ||
      this.agreeError()
    ) {
      return;
    }
    this.busy.set(true);
    this.stopTimer();
    const made = await this.callAccount((api) =>
      api.createWorkspace(name, slug, {
        inSingapore: true,
        terms: AGREEMENT_VERSIONS.terms,
        dpa: AGREEMENT_VERSIONS.dpa,
        officer: { name: officerName, email: officerEmail },
        retentionMonths: this.months(),
      }),
    );
    if (made.ok) {
      const { id, role } = made.data;
      // The address the database gave is the one gone to, whatever was typed.
      chooseWorkspace({ id, name: made.data.name, role, slug: made.data.slug });
      const kept = await this.keepLogo(id);
      this.goToPlace(
        made.data.slug,
        kept ? FIRST_PAGE_OF_A_NEW_ORGANISATION : FIRST_PAGE_WITHOUT_ITS_LOGO,
        true,
      );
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
    const fields =
      (made.details as { fields?: readonly { path?: string }[] } | null)
        ?.fields ?? [];
    const declared = fields.find(({ path }) =>
      path?.startsWith('declaration'),
    )?.path;
    if (declared) {
      // The database's own refusal of the declaration, said beside the part it names.
      if (declared === 'declaration.officer.email') {
        this.officerEmailError.set('Enter an e-mail address');
      } else if (declared.startsWith('declaration.officer')) {
        this.officerNameError.set('Enter who answers for personal data');
      } else if (declared === 'declaration.inSingapore') {
        this.singaporeError.set('Orbit is offered in Singapore only');
      } else {
        this.agreeError.set(
          'The terms have changed. Load the page again to read and accept them',
        );
      }
      return;
    }
    const closed =
      (made.details as { reason?: unknown } | null)?.reason ===
      'NO_OPERATOR_CONTACT';
    if (closed) {
      this.refusedFor.set('NO_OPERATOR_CONTACT');
      return;
    }
    if (
      reason === 'OUTSIDE_SINGAPORE' ||
      reason === 'COUNTRY_UNKNOWN' ||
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
