import {
  DestroyRef,
  inject,
  provideEnvironmentInitializer,
  type EnvironmentProviders,
} from '@angular/core';
import { SessionService } from '../auth';
import { FOLLOWED_EVENT } from './demo-events';

/**
 * Two tabs of one browser share the demonstration, and with it who is signed
 * in. When another tab changes it, this page asks again who it is answered
 * as: the same person carries on; anyone else, or nobody, and the page is
 * loaded afresh, so that it never shows one person while it is answered as
 * another.
 */
export function provideFollowOtherTabs(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const session = inject(SessionService);
    const follow = (): void => void session.refresh();
    document.addEventListener(FOLLOWED_EVENT, follow);
    inject(DestroyRef).onDestroy(() =>
      document.removeEventListener(FOLLOWED_EVENT, follow),
    );
  });
}
