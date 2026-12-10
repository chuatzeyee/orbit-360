import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { GROUP_WORDS, Group } from '../illustration/arcs';

/** The state of one group's answers for a reviewee. */
export type Coverage = 'ok' | 'under' | 'none' | 'off';

const LETTERS: Record<Group, string> = { self: 'S', manager: 'M', peer: 'P', report: 'DR' };

const SAID: Record<Coverage, string> = {
  ok: 'enough answers',
  under: 'below the minimum, not shown',
  none: 'none submitted',
  off: 'not asked',
};

/**
 * One group's coverage for a reviewee: a 30-by-24 cell
 * with the group's letters and a count. Emerald with a check where there are enough;
 * rose with a deep border and a lock where the group is under the minimum; amber where
 * nothing has been submitted; outlined and struck through where the group was not
 * asked. The state is in its accessible name as well, and a visible key goes beside a
 * table of them.
 */
@Component({
  selector: 'app-coverage-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    '[class]': "'cov ' + state()",
    role: 'img',
    '[attr.aria-label]': 'said()',
    '[attr.title]': 'said()',
  },
  template: `@if (state() === 'ok') {
      <app-icon name="check" [size]="14" />
    } @else if (state() === 'under') {
      <app-icon name="withheld" [size]="14" />
    }
    {{ letters() }}@if (count() !== null && state() !== 'off') {
      {{ count() }}
    }`,
})
export class CoverageCellComponent {
  readonly group = input.required<Group>();
  readonly state = input.required<Coverage>();
  /** How many have submitted, where it is known. */
  readonly count = input<number | null>(null);

  protected readonly letters = computed(() => LETTERS[this.group()]);
  protected readonly said = computed(() => {
    const count = this.count();
    const counted = count !== null && this.state() !== 'off' ? `, ${count} submitted` : '';
    return `${GROUP_WORDS[this.group()]}: ${SAID[this.state()]}${counted}`;
  });
}
