import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FREE_SERVICE_LIMITS, type ServiceLimits } from '@orbit360/contract';
import { IconComponent } from '../../../shared/ui';
import {
  loadPlatformConfig,
  type PlatformConfig,
} from '../../backend/platform-config';
import { KEYS, tabStorage } from '../../platform/keys';
import { startGoogleSignIn } from '../../platform/platform-auth.lazy';
import { ServiceLimitsComponent } from '../../site/service-limits.component';
import { takeArrival } from '../../tenant/arrival';
import { HERE } from '../../tenant/here';
import { GoogleSignInFormComponent } from '../google/google-sign-in-form.component';
import { type Notice, NoticeComponent } from '../notice.component';
import { GOOGLE_WORDS } from '../words';
import { SIGN_IN_NOT_FINISHED, WAYS_IN } from './sign-in-words';

/** Where somebody who asked to register an organisation is taken once signed in. */
const REGISTER_PATH = '/register';

/** Reads this build's platform configuration. Replaced in tests. */
export const PLATFORM_CONFIG_LOADER = new InjectionToken<
  () => Promise<PlatformConfig | null>
>('platform configuration loader', {
  providedIn: 'root',
  factory: () => () => loadPlatformConfig(),
});

/** What the front door asks the platform before anybody signs in. */
export interface ServiceStatus {
  readonly preview: boolean;
  readonly limits: ServiceLimits | null;
}

/** Asks the platform whether it is a preview and what it allows. Replaced in tests. */
export const SERVICE_STATUS_READER = new InjectionToken<
  () => Promise<ServiceStatus>
>('service status reader', {
  providedIn: 'root',
  factory: () => async () => {
    const { callAccount } = await import(
      '../../platform/platform-session.store'
    );
    const status = await callAccount((api) => api.platformStatus());
    return {
      preview: status.ok && status.data.preview,
      limits: (status.ok && status.data.limits) || null,
    };
  },
});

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
        @if (arrival; as arrival) {
          <p class="once-more" role="status">
            <app-icon name="info" [size]="16" />
            <span
              ><b>{{ arrival }}</b
              ><span>{{ words.onceMoreWhy }}</span></span
            >
          </p>
        }
        <div class="way">
          <app-google-sign-in-form [goingTo]="returnTo() ?? '/'" />
          @if (!arrival) {
            <p class="whose">{{ words.whose }}</p>
          }
        </div>
        @if (!arrival) {
        <div class="way">
          <button
            type="button"
            class="btn secondary lg block"
            [disabled]="registering()"
            (click)="register()"
          >
            {{ words.register }}
          </button>
          <p class="whose">{{ words.registerWhat }}</p>
          @if (failed()) {
            <p class="alert" role="alert">{{ unavailable }}</p>
          }
        </div>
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
          <p>
            <b>{{ words.soon }}</b>
            <span>{{ words.soonWhat }}</span>
          </p>
        </div>
      }
    }
    <app-service-limits [limits]="limits()" />
    <p class="docs">
      <a routerLink="/platform/privacy">Orbit privacy</a>
      <a routerLink="/platform/terms">Orbit terms</a>
    </p>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-5);
    }
    .way {
      display: grid;
      gap: var(--space-2);
    }
    .way .btn {
      width: 100%;
    }
    .whose {
      margin: 0;
      color: var(--ink-2);
      font: var(--type-small);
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
    .once-more > span {
      display: grid;
      gap: 2px;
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
    .soon p {
      display: grid;
      gap: 2px;
      margin: 0;
    }
    .soon b {
      color: var(--ink);
      font-weight: 600;
    }
    .soon span {
      font: var(--type-small);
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

  private readonly start = inject(GOOGLE_SIGN_IN_STARTER);

  protected readonly words = WAYS_IN;
  protected readonly unavailable = GOOGLE_WORDS.unavailable;
  /** Unknown until the configuration is read; `soon` where this build does not offer Google sign-in yet. */
  protected readonly google = signal<'unknown' | 'on' | 'soon'>('unknown');
  protected readonly preview = signal(false);
  /**
   * The ceilings shown. A build that does not offer Google yet asks the
   * platform nothing and shows the figures it was made with (a test of the
   * database holds them to the plan). One that does shows the platform's
   * own answer, and no table where the platform did not answer.
   */
  protected readonly limits = signal<ServiceLimits | null>(null);
  protected readonly registering = signal(false);
  protected readonly failed = signal(false);
  protected readonly notice: Notice | null = takeNotice();
  /**
   * Said where Orbit itself sent the tab on to this site from another (the
   * subdomain form): the one line that this is a second step, in place of
   * the offer to register.
   */
  protected readonly arrival: string | null = inject(ARRIVAL)()
    ? inject(HERE).place.slug === null
      ? WAYS_IN.onceMoreAccount
      : WAYS_IN.onceMoreOrganisation
    : null;

  constructor() {
    const readStatus = inject(SERVICE_STATUS_READER);
    void inject(PLATFORM_CONFIG_LOADER)()
      .catch(() => null)
      .then((config) => {
        this.google.set(config?.googleEnabled ? 'on' : 'soon');
        if (!config?.googleEnabled) {
          this.limits.set(FREE_SERVICE_LIMITS);
        }
        // Only a build that offers Google asks the platform anything before sign-in.
        if (config?.googleEnabled) {
          void readStatus()
            .catch(() => ({ preview: false, limits: null }))
            .then(({ preview, limits }) => {
              this.preview.set(preview);
              this.limits.set(limits);
            });
        }
      });
  }

  /** The same sign-in, with the registration page as where to go next. */
  protected register(): void {
    if (this.registering()) {
      return;
    }
    this.registering.set(true);
    this.failed.set(false);
    // Having left, the page stays busy until the browser has gone.
    this.start(REGISTER_PATH)
      .catch(() => false)
      .then((left) => {
        this.registering.set(left);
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
