import { inject, type Provider } from '@angular/core';
import { BEFORE_PLATFORM } from '../backend/backend.interceptor';
import { HERE } from '../tenant/here';

/**
 * For `app.config.ts`. At an organisation's address the first request of a
 * tab of the platform waits until the organisation has been entered; every
 * later one finds that done. In the root place there is nothing to enter.
 * The code that enters is fetched with the platform, never before.
 */
export function provideTenantEntry(): Provider {
  return {
    provide: BEFORE_PLATFORM,
    useFactory: () => {
      const { slug } = inject(HERE).place;
      let entered: Promise<void> | undefined;
      return () => {
        if (slug === null) {
          return Promise.resolve();
        }
        entered ??= import('./tenant-entry').then(({ enterTenant }) =>
          enterTenant(slug),
        );
        return entered;
      };
    },
  };
}
