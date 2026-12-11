import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import {
  FREE_SERVICE_LIMITS,
  type OperatorContact,
  type ServiceLimits,
} from '@orbit360/contract';
import {
  loadPlatformConfig,
  type PlatformConfig,
} from '../backend/platform-config';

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
  /** Whoever operates Orbit; `null` where none is set; absent where the platform did not say. */
  readonly operatorContact?: OperatorContact | null;
}

/** Asks the platform whether it is a preview and what it allows. Replaced in tests. */
export const SERVICE_STATUS_READER = new InjectionToken<
  () => Promise<ServiceStatus>
>('service status reader', {
  providedIn: 'root',
  factory: () => async () => {
    const { callAccount } = await import('../platform/platform-session.store');
    const status = await callAccount((api) => api.platformStatus());
    return {
      preview: status.ok && status.data.preview,
      limits: (status.ok && status.data.limits) || null,
      ...(status.ok && status.data.operatorContact !== undefined
        ? { operatorContact: status.data.operatorContact }
        : {}),
    };
  },
});

/**
 * What is known of the service before anybody signs in, asked once however
 * many parts of the front door show it: whether this build offers Google
 * sign-in, whether the platform calls itself a preview, and the ceilings of
 * the free service. A build that does not offer Google yet asks the platform
 * nothing and shows the figures it was made with (a test of the database
 * holds them to the plan). One that does shows the platform's own answer,
 * and no ceilings where the platform did not answer.
 */
@Injectable({ providedIn: 'root' })
export class ServiceStatusStore {
  /** Unknown until the configuration is read; `soon` where this build does not offer Google sign-in yet. */
  readonly google = signal<'unknown' | 'on' | 'soon'>('unknown');
  readonly preview = signal(false);
  readonly limits = signal<ServiceLimits | null>(null);
  /** The operator's contact: the one built into the pages or the platform's own; unknown until either says, `null` where the platform says there is none and the build names none. */
  readonly operatorContact = signal<OperatorContact | null | 'unknown'>(
    'unknown',
  );

  private readonly loadConfig = inject(PLATFORM_CONFIG_LOADER);
  private readonly readStatus = inject(SERVICE_STATUS_READER);
  private asked = false;

  /** Asks once; every later call is nothing. */
  ask(): void {
    if (this.asked) {
      return;
    }
    this.asked = true;
    void this.loadConfig()
      .catch(() => null)
      .then((config) => {
        // The contact built into the pages is shown at once, and stands
        // wherever the database has none to give or cannot be reached.
        const built = config?.operatorContact ?? null;
        if (built) {
          this.operatorContact.set(built);
        }
        this.google.set(config?.googleEnabled ? 'on' : 'soon');
        if (!config?.googleEnabled) {
          this.limits.set(FREE_SERVICE_LIMITS);
          return;
        }
        // Only a build that offers Google asks the platform anything before sign-in.
        void this.readStatus()
          .catch(() => ({ preview: false, limits: null }))
          .then((status: ServiceStatus) => {
            this.preview.set(status.preview);
            this.limits.set(status.limits);
            if (status.operatorContact !== undefined) {
              this.operatorContact.set(status.operatorContact ?? built);
            }
          });
      });
  }
}
