import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ORGANISATIONS_PATH } from '../core/platform/after-sign-in';
import { PlatformSessionStore } from '../core/platform/platform-session.store';
import { HERE } from '../core/tenant/here';
import { IconComponent } from '../shared/ui';
import { AccountFrameComponent } from './account-frame.component';

/**
 * For an account at the address of an organisation it is not in. The words
 * are the same whether the organisation exists, is suspended, has removed
 * the person or was never there: an address tells a stranger nothing. It
 * says which Google address signed in, since the wrong account is the usual
 * cause, and gives the two ways on.
 */
@Component({
  selector: 'app-not-a-member-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, AccountFrameComponent],
  template: `
    <app-account-frame
      heading="You are not in an organisation at this address"
      icon="no-access"
      [address]="session()?.email ?? null"
    >
      <p class="reason" role="status">
        <app-icon name="info" [size]="18" />
        <span
          >If someone added you, ask which address they entered, then sign out
          and sign in with that Google account</span
        >
      </p>
      <div class="actions">
        <a class="btn secondary" [href]="organisations">Your organisations</a>
      </div>
    </app-account-frame>
  `,
  styleUrl: './account-pages.scss',
})
export class NotAMemberPage {
  private readonly store = inject(PlatformSessionStore);

  protected readonly session = this.store.session;
  /** The account's own pages are in the root place: a whole address, and a fresh load. */
  protected readonly organisations = inject(HERE).addressOf(
    null,
    ORGANISATIONS_PATH,
  );

  constructor() {
    if (!this.session()) {
      void this.store.load();
    }
  }
}
