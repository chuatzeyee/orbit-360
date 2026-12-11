import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FRESH_LOAD, SIGN_IN_PATH } from '../core/auth';
import {
  NOT_A_MEMBER_PATH,
  ORGANISATIONS_PATH,
  afterSignIn,
} from '../core/platform/after-sign-in';
import { keeper } from '../core/platform/platform-auth.service';
import { follow, ways } from '../core/platform/platform.guards';
import { PlatformSessionStore } from '../core/platform/platform-session.store';
import { chosenWorkspace } from '../core/platform/workspace.store';
import { SkeletonComponent } from '../shared/ui';

/**
 * Where a Google sign-in comes back to. It reads the code from the address
 * itself, not from the router, so a closing slash or a redirect cannot lose
 * it; exchanges it for a session; takes the code out of the address; and
 * sends the account on by the one rule, to the place it was going to. A sign-in that did not finish goes
 * back to the sign-in page, which says why.
 */
@Component({
  selector: 'app-callback-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonComponent],
  template: `
    <div class="row">
      <div class="c">
        <app-skeleton label="Signing you in" [lines]="2" />
      </div>
    </div>
  `,
})
export class CallbackPage {
  private readonly going = ways();
  private readonly freshLoad = inject(FRESH_LOAD);
  private readonly sessions = inject(PlatformSessionStore);
  private readonly window = inject(DOCUMENT).defaultView;

  constructor() {
    void this.finish();
  }

  private async finish(): Promise<void> {
    const auth = keeper();
    const location = this.window?.location;
    const done = await auth.complete(location?.search ?? '');
    // The code has been used or refused: it has no place in the address or the history.
    this.window?.history.replaceState(null, '', location?.pathname ?? '');
    if (!done.ok) {
      this.freshLoad(SIGN_IN_PATH);
      return;
    }
    const read = await this.sessions.load();
    if (!read.ok) {
      // Nothing is known of the account's organisations: the list says so and offers to try again.
      await follow(
        {
          kind: 'page',
          path:
            this.going.placeSlug === null
              ? ORGANISATIONS_PATH
              : NOT_A_MEMBER_PATH,
        },
        this.going,
      );
      return;
    }
    await follow(
      afterSignIn(read.data, {
        returnTo: auth.takeReturnPlace(),
        remembered: chosenWorkspace(),
      }),
      this.going,
    );
  }
}
