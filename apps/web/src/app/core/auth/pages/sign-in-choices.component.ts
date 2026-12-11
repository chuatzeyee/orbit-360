import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../../shared/ui';
import { KEYS, tabStorage } from '../../platform/keys';
import { startGoogleSignIn } from '../../platform/platform-auth.lazy';
import { ServiceLimitsComponent } from '../../site/service-limits.component';
import { ServiceStatusStore } from '../../site/service-status.store';
import { takeArrival } from '../../tenant/arrival';
import { HERE } from '../../tenant/here';
import { GoogleSignInFormComponent } from '../google/google-sign-in-form.component';
import { type Notice, NoticeComponent } from '../notice.component';
import { GOOGLE_WORDS } from '../words';
import { SIGN_IN_NOT_FINISHED, WAYS_IN } from './sign-in-words';

/** Where somebody who asked to register an organisation is taken once signed in. */
const REGISTER_PATH = '/register';

export {
  PLATFORM_CONFIG_LOADER,
  SERVICE_STATUS_READER,
  type ServiceStatus,
} from '../../site/service-status.store';

/** Whether Orbit sent the tab on to this site from another, read once. Replaced in tests. */
export const ARRIVAL = new InjectionToken<() => boolean>('arrival', {
  providedIn: 'root',
  factory: () => () => takeArrival(),
});

/** Leaves for Google, to come back to a path of this place. Replaced in tests. */
export const GOOGLE_SIGN_IN_STARTER = new InjectionToken<
  (goingTo: string) => Promise<boolean>
>('google sign-in starter', {
  providedIn: 'root',
  factory: () => startGoogleSignIn,
});

/**
 * The ways in. With a Google account, for somebody an organisation has
 * added; or by registering an organisation, which is the same sign-in with
 * the registration page as where to go next. Until this build offers Google
 * sign-in, their place says that it is not open yet: no button is drawn that
 * could not work, and nothing is asked of the platform. Under them, what the
 * free service allows. A sign-in that came back unfinished is said once,
 * above everything.
 */
@Component({
  selector: 'app-sign-in-choices',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    IconComponent,
    NoticeComponent,
    GoogleSignInFormComponent,
    ServiceLimitsComponent,
  ],
  template: `
    <app-auth-notice [notice]="notice" />
    @switch (google()) {
      @case ('on') {
        @if (arrival(); as arrival) {
          <p class="once-more" role="status">
            <app-icon name="info" [size]="16" />
            <b>{{ arrival }}</b>
          </p>
        }
        @if (bare() && !arrival()) {
          <ng-container *ngTemplateOutlet="registering" />
        }
        <app-google-sign-in-form
          [goingTo]="returnTo() ?? '/'"
          [quiet]="bare() && !arrival()"
        />
        @if (!bare() && !arrival()) {
          <ng-container *ngTemplateOutlet="registering" />
        }
        @if (preview()) {
          <p class="preview" role="note">
            <app-icon name="info" [size]="16" /><span>{{ words.preview }}</span>
          </p>
        }
      }
      @case ('soon') {
        <div class="soon" role="status">
          <span class="tile sm t-slate"
            ><app-icon name="in-progress" [size]="18"
          /></span>
          <b>{{ words.soon }}</b>
        </div>
      }
    }
    <!-- Registering an organisation. Where the page speaks to somebody who has none yet (the front door at Orbit's own address) it leads and is the filled button. -->
    <ng-template #registering>
      <div class="way">
        <button
          type="button"
          class="btn lg block"
          [class.primary]="bare()"
          [class.secondary]="!bare()"
          [disabled]="busy()"
          (click)="register()"
        >
          {{ words.register }}
        </button>
        @if (failed()) {
          <p class="alert" role="alert">{{ unavailable }}</p>
        }
      </div>
    </ng-template>
    @if (!bare()) {
      <app-service-limits [limits]="limits()" />
      <p class="docs">
        <a routerLink="/platform/privacy">Orbit privacy</a>
        <a routerLink="/platform/terms">Orbit terms</a>
      </p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-5);
    }
    app-auth-notice:empty {
      display: none;
    }
    .way {
      display: grid;
      gap: var(--space-2);
    }
    .way .btn {
      width: 100%;
    }
    .once-more {
      display: flex;
      gap: var(--space-2);
      margin: 0;
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
      color: var(--ink-2);
      font: var(--type-small);
    }
    .once-more b {
      color: var(--ink);
      font-weight: 600;
    }
    .preview {
      display: flex;
      gap: var(--space-2);
      margin: 0;
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
      color: var(--ink-2);
      font: var(--type-small);
    }
    .preview app-icon {
      flex: none;
      margin-top: 2px;
    }
    .soon {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border: 1px dashed var(--line-strong, var(--line));
      border-radius: var(--radius-control);
      color: var(--ink-2);
    }
    .soon b {
      color: var(--ink);
      font-weight: 600;
    }
    .docs {
      display: flex;
      flex-wrap: wrap;
      gap: 0 var(--space-5);
      margin: 0;
      font: var(--type-small);
    }
    .docs a {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      color: var(--ink-2);
    }
  `,
})
export class SignInChoicesComponent {
  /** The address the person was going to, kept across the sign-in. */
  readonly returnTo = input<string | null>(null);
  /**
   * The ways in alone: no table of what the free service allows and no links
   * to Orbit's documents under them. For the front door at Orbit's own
   * address, which shows the ways twice and both of those once, further down.
   */
  readonly bare = input(false);
  /** Whether Orbit sent the tab on to this site from another: the page reads it once and says so here. */
  readonly arrived = input(false);

  private readonly here = inject(HERE);

  private readonly start = inject(GOOGLE_SIGN_IN_STARTER);

  protected readonly words = WAYS_IN;
  protected readonly unavailable = GOOGLE_WORDS.unavailable;
  private readonly status = inject(ServiceStatusStore);
  /** Unknown until the configuration is read; `soon` where this build does not offer Google sign-in yet. */
  protected readonly google = this.status.google;
  protected readonly preview = this.status.preview;
  /** The ceilings shown: the build's own where Google is not offered, otherwise the platform's answer, or none. */
  protected readonly limits = this.status.limits;
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);
  protected readonly notice: Notice | null = takeNotice();
  /**
   * Said where Orbit itself sent the tab on to this site from another (the
   * subdomain form): the one line that this is a second step, in place of
   * the offer to register.
   */
  protected readonly arrival = computed(() => {
    if (!this.arrived()) {
      return null;
    }
    return this.here.place.slug === null
      ? WAYS_IN.onceMoreAccount
      : WAYS_IN.onceMoreOrganisation;
  });

  constructor() {
    this.status.ask();
  }

  /** The same sign-in, with the registration page as where to go next. */
  protected register(): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.failed.set(false);
    // Having left, the page stays busy until the browser has gone.
    this.start(REGISTER_PATH)
      .catch(() => false)
      .then((left) => {
        this.busy.set(left);
        this.failed.set(!left);
      });
  }
}

/** Why the last sign-in did not finish, read once and then forgotten. */
function takeNotice(): Notice | null {
  const kept = tabStorage();
  const reason = kept.getItem(KEYS.notice);
  kept.removeItem(KEYS.notice);
  return reason === 'google' || reason === 'unreachable'
    ? SIGN_IN_NOT_FINISHED[reason]
    : null;
}
