import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { FREE_SERVICE_LIMITS, type ServiceLimits } from '@orbit360/contract';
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
        this.google.set(config?.googleEnabled ? 'on' : 'soon');
        if (!config?.googleEnabled) {
          this.limits.set(FREE_SERVICE_LIMITS);
          return;
        }
        // Only a build that offers Google asks the platform anything before sign-in.
        void this.readStatus()
          .catch(() => ({ preview: false, limits: null }))
          .then(({ preview, limits }) => {
            this.preview.set(preview);
            this.limits.set(limits);
          });
      });
  }
}
