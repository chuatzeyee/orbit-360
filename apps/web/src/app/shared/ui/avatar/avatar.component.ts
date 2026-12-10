import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { initials } from './initials';

export type Who = 1 | 2 | 3 | 4 | 5;

/** The drawn sizes: 28, 36, 56 and 84 pixels. */
export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

/** The eight hues an initials disc takes, chosen from the name so a person keeps theirs. */
export const AVATAR_HUES = 8;

/** A stable hue from 1 to 8 for a name. */
export function hueOf(name: string): number {
  let sum = 0;
  for (const char of name) sum = (sum * 31 + (char.codePointAt(0) ?? 0)) % 9973;
  return (sum % AVATAR_HUES) + 1;
}

/**
 * A person as an initials disc; never a photograph. The disc takes one of eight
 * hues from the name (wash behind, deep initials); `who` gives it one of the five
 * reviewee colours instead.
 * `progress` (0 to 100) draws the completion ring round it, which must always stand
 * beside its count in words. An avatar identifies nobody alone, so it is
 * hidden from assistive technology: the full name belongs beside it.
 */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[class.disc]': 'arc() === null',
    '[class.av]': 'arc() !== null',
    '[class.sm]': "size() === 'sm'",
    '[class.lg]': "size() === 'lg'",
    '[class.xl]': "size() === 'xl'",
    '[attr.data-who]': 'who() ?? null',
    '[attr.data-hue]': 'who() ? null : hue()',
    '[style.--p]': 'arc()',
  },
  template: `@if (arc() === null) {
      {{ letters() }}
    } @else {
      <svg viewBox="0 0 44 44">
        <circle class="av-track" cx="22" cy="22" r="20.5" />
        <circle class="av-arc" cx="22" cy="22" r="20.5" pathLength="100" />
      </svg>
      <span>{{ letters() }}</span>
    }`,
})
export class AvatarComponent {
  readonly name = input.required<string>();
  readonly who = input<Who>();
  readonly progress = input<number>();
  readonly size = input<AvatarSize>('md');

  protected readonly letters = computed(() => initials(this.name()));
  protected readonly hue = computed(() => hueOf(this.name()));
  protected readonly arc = computed(() => {
    const share = this.progress();
    return share === undefined ? null : Math.min(100, Math.max(0, share));
  });
}
