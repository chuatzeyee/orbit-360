import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { ThemeChoiceComponent } from '../theme/theme-choice.component';
import { ThemeToggleComponent } from '../theme/theme-toggle.component';
import { AccountMenuComponent } from './account-menu.component';
import { BrandComponent } from './brand.component';
import { Disclosure } from './disclosure';
import { PageBleed } from './page-bleed';
import { ShellNav } from './shell-nav';

/**
 * The top bar. For a signed-in person it shows
 * under 900 pixels only, where the rail is not: the brand, the theme toggle and the
 * avatar, which opens the account panel (with Match my device, since the toggle offers
 * Light and Dark alone). When nobody is signed in it is the whole bar at every width:
 * the brand and the theme control, and nothing else.
 */
@Component({
  selector: 'app-top-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BrandComponent,
    ThemeChoiceComponent,
    ThemeToggleComponent,
    AccountMenuComponent,
  ],
  template: `
    <header class="bar">
      <app-brand [home]="nav.home()" [compact]="!!nav.person()" />
      <span class="spacer"></span>
      @if (nav.person(); as person) {
        <app-theme-toggle />
        <div class="top-account">
          <button
            #accountButton
            class="avatar"
            type="button"
            aria-controls="top-account-panel"
            [attr.aria-expanded]="account.open()"
            [attr.aria-label]="'Account: ' + person.displayName"
            (click)="account.toggle()"
          >
            <span aria-hidden="true">{{ nav.initials() }}</span>
          </button>
          <div class="panel" id="top-account-panel" [hidden]="!account.open()">
            <app-account-menu [offerDevice]="true" (chosen)="account.close()" />
          </div>
        </div>
      } @else if (bleed.on()) {
        <!-- Over the front door the bar is all but bare: the theme is one small control. -->
        <app-theme-toggle />
      } @else {
        <app-theme-choice />
      }
    </header>
  `,
  styleUrl: './top-bar.component.scss',
  host: {
    '[class.signed-out]': '!nav.person()',
    '(document:keydown.escape)': 'account.onEscape($event)',
    '(document:pointerdown)': 'account.onPress($event)',
  },
})
export class TopBarComponent {
  protected readonly nav = inject(ShellNav);
  protected readonly bleed = inject(PageBleed);
  private readonly accountButton =
    viewChild<ElementRef<HTMLElement>>('accountButton');

  protected readonly account = new Disclosure(
    () => this.accountButton()?.nativeElement,
    '.top-account',
  );

  constructor() {
    effect(() => {
      this.nav.moved();
      untracked(() => this.account.open.set(false));
    });
  }
}
