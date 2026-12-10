import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AvatarComponent, Who } from './avatar.component';

/** One person in a group of avatars. */
export interface GroupMember {
  readonly name: string;
  /** Their reviewee colour, in a review session. */
  readonly who?: Who;
}

/**
 * An avatar group: up to three discs that overlap by less
 * than a third (5 pixels at 28, 8 at 36), each with a 2-pixel ring of the card's colour
 * so the initials stay whole, then a "+N" disc. The whole group is one image whose name
 * lists every person.
 */
@Component({
  selector: 'app-avatar-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarComponent],
  host: {
    class: 'av-stack',
    role: 'img',
    '[class.sm]': "size() === 'sm'",
    '[attr.aria-label]': 'names()',
  },
  template: `
    @for (member of shown(); track $index) {
      <app-avatar [name]="member.name" [who]="member.who" [size]="size()" />
    }
    @if (more() > 0) {
      <span class="disc more" [class.sm]="size() === 'sm'" aria-hidden="true">+{{ more() }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }

    :host > * {
      box-shadow:
        0 0 0 2px var(--paper-raised),
        inset 0 0 0 1px var(--rule);
    }

    :host > * + * {
      margin-left: -8px;
    }

    :host(.sm) > * + * {
      margin-left: -5px;
    }

    .more {
      background: var(--paper-sunk-2);
      color: var(--ink-2);
    }
  `,
})
export class AvatarGroupComponent {
  readonly people = input.required<readonly GroupMember[]>();
  readonly size = input<'sm' | 'md'>('md');
  /** How many discs before "+N". */
  readonly max = input(3);

  protected readonly shown = computed(() => this.people().slice(0, this.max()));
  protected readonly more = computed(() => Math.max(0, this.people().length - this.max()));
  protected readonly names = computed(() => this.people().map((p) => p.name).join(', '));
}
