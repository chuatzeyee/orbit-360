// A strip of ticks, one a thing counted. The host is the strip itself, so the caller
// writes the entrance on it (data-in="ticks" and its order); a strip that is carried
// between two scenes names each tick for the carry. A count too large for one line
// stacks in a block ten wide, a row of ten a line, so it is read as tens and ones.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';

export type TicksVariant = '' | 'tall';

/** The widest strip drawn as one line; a larger count stacks in rows of this many. */
export const TICKS_IN_A_ROW = 10;

@Component({
  selector: 'app-neue-ticks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'nv-ticks',
    '[class.nv-ticks--tall]': "variant() === 'tall'",
    '[class.nv-ticks--block]': 'ticks().length > blockOver',
    'aria-hidden': 'true',
  },
  template: `@for (at of ticks(); track at) {
    <i [attr.data-carry]="carryOf(at)"></i>
  }`,
})
export class NeueTicksComponent {
  readonly n = input.required<number>();
  readonly variant = input<TicksVariant>('');
  readonly carry = input<string | null>(null);

  protected readonly blockOver = TICKS_IN_A_ROW;

  protected readonly ticks = computed(() =>
    Array.from(
      { length: Math.max(0, Math.trunc(this.n()) || 0) },
      (_, at) => at,
    ),
  );

  protected carryOf(at: number): string | null {
    const carry = this.carry();
    return carry ? `${carry}-${at}` : null;
  }
}
