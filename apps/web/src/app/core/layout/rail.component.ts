import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/ui';
import { LookChoiceComponent } from '../theme/look-choice.component';
import { ThemeChoiceComponent } from '../theme/theme-choice.component';
import { AccountMenuComponent } from './account-menu.component';
import { BrandComponent } from './brand.component';
import { Disclosure } from './disclosure';
import { ShellNav } from './shell-nav';

/**
 * The rail, at 900 pixels and wider: the brand,
 * the navigation for the person's role in groups with overline labels, and at its foot
 * the theme control and the account card. The card opens a panel with Change password
 * and Sign out; its own icon button signs out at once.
 */
@Component({
  selector: 'app-rail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    IconComponent,
    BrandComponent,
    ThemeChoiceComponent,
    LookChoiceComponent,
    AccountMenuComponent,
  ],
  templateUrl: './rail.component.html',
  styleUrl: './rail.component.scss',
  host: {
    class: 'rail',
    '(document:keydown.escape)': 'account.onEscape($event)',
    '(document:pointerdown)': 'account.onPress($event)',
  },
})
export class RailComponent {
  protected readonly nav = inject(ShellNav);
  private readonly accountButton =
    viewChild<ElementRef<HTMLElement>>('accountButton');

  protected readonly account = new Disclosure(
    () => this.accountButton()?.nativeElement,
    '.rail-account',
  );

  constructor() {
    // A move to another page closes the panel; the shell moves focus to the page.
    effect(() => {
      this.nav.moved();
      untracked(() => this.account.open.set(false));
    });
  }
}
