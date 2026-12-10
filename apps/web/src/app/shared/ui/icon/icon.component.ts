import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { IconName } from './icon-name';

/** The sizes an icon is drawn at, in pixels. */
export type IconSize = 14 | 16 | 18 | 20 | 24 | 28 | 32;

/** The first build's two sizes, still accepted: 'sm' is 16, 'md' is 20. */
type LegacyIconSize = 'sm' | 'md';

const LEGACY: Record<LegacyIconSize, IconSize> = { sm: 16, md: 20 };

/**
 * One icon from the sprite. Without a label it is hidden from assistive technology: it
 * stands beside a word, or inside a button that carries a name. With a
 * label it is the only carrier of its meaning, and is an image with that name.
 */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg
    class="ico"
    [class]="'s' + px()"
    [attr.aria-hidden]="label() ? null : 'true'"
    [attr.role]="label() ? 'img' : null"
    [attr.aria-label]="label() || null"
    focusable="false"
  >
    <use [attr.href]="href()" />
  </svg>`,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  readonly size = input<IconSize | LegacyIconSize>(20);
  /** Set only when the icon is the sole label of what it stands in. */
  readonly label = input<string>();

  protected readonly px = computed<IconSize>(() => {
    const size = this.size();
    return typeof size === 'number' ? size : LEGACY[size];
  });
  protected readonly href = computed(() => `#i-${this.name()}`);
}
