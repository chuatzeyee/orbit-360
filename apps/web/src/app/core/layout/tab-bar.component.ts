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
 * everyone else gets Account. On a page that lives under the sheet, the last tab shows
 * that page's own icon and word and is the current one. The bar is docked to the foot of
 * the window and is opaque, so nothing reads through it, and it keeps clear of the home
 * indicator. While the password is temporary there is no tab bar.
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
  /**
   * The destination under the sheet that the page shown belongs to. The last tab then
   * carries that destination's own icon and word, so the bar always names where the
   * person is: on People it says People, not More.
   */
  protected readonly sheetItem = computed(() => {
    const section = this.nav.section();
    return section && this.nav.more().includes(section) ? section : null;
  });
  /** True while the page shown is one of the sheet's own destinations. */
  protected readonly sheetCurrent = computed(
    () =>
      this.nav.onChangePassword() ||
      this.nav.onDataProtection() ||
      this.sheetItem() !== null,
  );
  protected readonly sheetIcon = computed(
    () =>
      this.sheetItem()?.icon ?? (this.nav.administrator() ? 'menu' : 'account'),
  );

  constructor() {
    effect(() => {
      this.nav.moved();
      untracked(() => this.sheet.open.set(false));
    });
  }
}
