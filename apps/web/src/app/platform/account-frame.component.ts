import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
} from '@angular/core';
import { FRESH_LOAD, SIGN_IN_PATH } from '../core/auth';
import { LAZY_PLATFORM_AUTH } from '../core/platform/platform-auth.lazy';
import { IconComponent, type IconName } from '../shared/ui';

/**
 * The frame of a page that belongs to an account and to no workspace: one
 * sheet at a reading width with a tile, the title, a lede, the page's own
 * content, and beneath it whose account this is with the way out. The
 * address is the verified Google address, so a person who signed in with the
 * wrong account sees it at once.
 */
@Component({
  selector: 'app-account-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <div class="row">
      <div class="c">
        <section class="card sheet" [attr.aria-labelledby]="titleId">
          <header class="head">
            <span class="tile lg t-royal"
              ><app-icon [name]="icon()" [size]="24"
            /></span>
            <h1 class="title" [id]="titleId">{{ heading() }}</h1>
            @if (lede()) {
              <p class="lede">{{ lede() }}</p>
            }
          </header>
          <ng-content />
          <footer class="whose">
            @if (address(); as address) {
              <p class="as">
                <app-icon name="account" [size]="16" />
                <span>Signed in as {{ address }}</span>
              </p>
            }
            <button
              type="button"
              class="btn ghost sm"
              [disabled]="leaving()"
              (click)="signOut()"
            >
              <app-icon name="sign-out" [size]="16" />Sign out
            </button>
          </footer>
        </section>
      </div>
    </div>
  `,
  styles: `
    .c {
      display: grid;
      justify-items: center;
    }
    .sheet {
      display: grid;
      gap: var(--space-6);
      width: min(640px, 100%);
      padding: clamp(24px, 5vw, 48px);
      box-shadow: var(--shadow-2);
    }
    .head {
      display: grid;
      gap: var(--space-3);
      justify-items: start;
    }
    .title {
      overflow-wrap: anywhere;
      margin: var(--space-2) 0 0;
    }
    .lede {
      margin: 0;
      color: var(--ink-2);
      overflow-wrap: anywhere;
    }
    .whose {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);
      padding-top: var(--space-5);
      border-top: var(--border-hair);
    }
    .as {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      color: var(--ink-3);
      font: var(--type-small);
      overflow-wrap: anywhere;
      min-width: 0;
    }
    .as app-icon {
      flex: none;
    }
    .btn {
      min-height: 44px;
    }
  `,
})
export class AccountFrameComponent {
  readonly heading = input.required<string>();
  readonly lede = input('');
  readonly icon = input<IconName>('cycle');
  /** The account's verified address, where it is known. */
  readonly address = input<string | null>(null);

  private readonly freshLoad = inject(FRESH_LOAD);

  protected readonly titleId = 'account-page-title';
  protected readonly leaving = signal(false);

  protected signOut(): void {
    this.leaving.set(true);
    // Whatever the sign-in server says, this tab forgets the session.
    void LAZY_PLATFORM_AUTH.signOut()
      .catch(() => undefined)
      .then(() => this.freshLoad(SIGN_IN_PATH));
  }
}
