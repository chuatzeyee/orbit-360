import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/ui';
import { AccountMenuComponent } from './account-menu.component';
import { Disclosure } from './disclosure';
import { ShellNav } from './shell-nav';

/**
 * The floating tab bar, under 900 pixels: an icon
 * above a short word for each of the person's main destinations, and a last tab that
 * opens a sheet. Administrators get More (Surveys, People, Organisation and the account entries);
 * everyone else gets Account. While the password is temporary there is no tab bar.
 */
@Component({
  selector: 'app-tab-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, AccountMenuComponent],
  templateUrl: './tab-bar.component.html',
  styleUrl: './tab-bar.component.scss',
  host: {
    '[hidden]': 'nav.tabs().length === 0',
    '(document:keydown.escape)': 'sheet.onEscape($event)',
    '(document:pointerdown)': 'sheet.onPress($event)',
  },
})
export class TabBarComponent {
  protected readonly nav = inject(ShellNav);
  private readonly sheetButton =
    viewChild<ElementRef<HTMLElement>>('sheetButton');

  protected readonly sheet = new Disclosure(
    () => this.sheetButton()?.nativeElement,
    '.tab-sheet, .sheet-btn',
  );

  /** More for administrators, Account for everyone else. */
  protected readonly sheetName = computed(() =>
    this.nav.administrator() ? 'More' : 'Account',
  );
  /** True while the page shown is one of the sheet's own destinations. */
  protected readonly sheetCurrent = computed(() => {
    const section = this.nav.section();
    return (
      this.nav.onChangePassword() ||
      (!!section && this.nav.more().includes(section))
    );
  });

  constructor() {
    effect(() => {
      this.nav.moved();
      untracked(() => this.sheet.open.set(false));
    });
  }
}
