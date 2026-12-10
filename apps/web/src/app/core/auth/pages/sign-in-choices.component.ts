import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../../shared/ui';
import {
  loadPlatformConfig,
  type PlatformConfig,
} from '../../backend/platform-config';
import { KEYS, tabStorage } from '../../platform/keys';
import { GoogleSignInFormComponent } from '../google/google-sign-in-form.component';
import { type Notice, NoticeComponent } from '../notice.component';
import { SIGN_IN_NOT_FINISHED, WAYS_IN } from './sign-in-words';

/** Reads this build's platform configuration. Replaced in tests. */
export const PLATFORM_CONFIG_LOADER = new InjectionToken<
  () => Promise<PlatformConfig | null>
>('platform configuration loader', {
  providedIn: 'root',
  factory: () => () => loadPlatformConfig(),
});

/** Asks the platform whether it is a preview. Replaced in tests. */
export const PREVIEW_READER = new InjectionToken<() => Promise<boolean>>(
  'preview reader',
  {
    providedIn: 'root',
    factory: () => async () => {
      const { callAccount } = await import(
        '../../platform/platform-session.store'
      );
      const status = await callAccount((api) => api.platformStatus());
      return status.ok && status.data.preview;
    },
  },
);

/**
 * The two ways in. With a Google account, where this build offers it: until
 * then its place says that it is not open yet, no button is drawn that could not
 * work, and nothing is asked of the platform. Or the demonstration, which is
 * always there. A sign-in that came back unfinished is said once, above both.
 */
@Component({
  selector: 'app-sign-in-choices',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    IconComponent,
    NoticeComponent,
    GoogleSignInFormComponent,
  ],
  template: `
    <app-auth-notice [notice]="notice" />
    @switch (google()) {
      @case ('on') {
        <div class="way">
          <app-google-sign-in-form [goingTo]="returnTo() ?? '/'" />
          <p class="whose">{{ words.whose }}</p>
          @if (preview()) {
            <p class="preview" role="note">
              <app-icon name="info" [size]="16" /><span>{{ words.preview }}</span>
            </p>
          }
        </div>
      }
      @case ('soon') {
        <p class="soon" role="status">
          <span class="tile sm t-slate"
            ><app-icon name="in-progress" [size]="18"
          /></span>
          <span>{{ words.soon }}</span>
        </p>
      }
    }
    @if (google() !== 'none') {
      <p class="or" aria-hidden="true"><span>or</span></p>
    }
    <button
      type="button"
      class="btn lg demo"
      [class.secondary]="google() === 'on'"
      [class.primary]="google() !== 'on'"
      (click)="demonstration.emit()"
    >
      {{ words.demo }}
    </button>
    <p class="docs">
      <a routerLink="/platform/privacy">Orbit privacy</a>
      <a routerLink="/platform/terms">Orbit terms</a>
    </p>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }
    .way {
      display: grid;
      gap: var(--space-3);
    }
    .whose {
      margin: 0;
      color: var(--ink-2);
      font: var(--type-small);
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
      margin: 0;
      padding: var(--space-3) var(--space-4);
      border: 1px dashed var(--line-strong, var(--line));
      border-radius: var(--radius-control);
      color: var(--ink-2);
      font-weight: 540;
    }
    .or {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      margin: 0;
      color: var(--ink-3);
      font: var(--type-small);
    }
    .or::before,
    .or::after {
      content: '';
      flex: 1;
      border-top: var(--border-hair);
    }
    .demo {
      width: 100%;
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
  /** "Try the demonstration" was pressed. */
  readonly demonstration = output();

  protected readonly words = WAYS_IN;
  /** Unknown until the configuration is read; `none` where this build has no platform at all. */
  protected readonly google = signal<'unknown' | 'on' | 'soon' | 'none'>(
    'unknown',
  );
  protected readonly preview = signal(false);
  protected readonly notice: Notice | null = takeNotice();

  constructor() {
    const readPreview = inject(PREVIEW_READER);
    void inject(PLATFORM_CONFIG_LOADER)()
      .catch(() => null)
      .then((config) => {
        this.google.set(
          config === null ? 'none' : config.googleEnabled ? 'on' : 'soon',
        );
        // Only a build that offers Google asks the platform anything before sign-in.
        if (config?.googleEnabled) {
          void readPreview()
            .catch(() => false)
            .then((preview) => this.preview.set(preview));
        }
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
