import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * The one bar for a linear quantity; here a share from 0 to 100. Every
 * meter has its figure in text: beside it, where the meter is then hidden from
 * assistive technology, or in `label` when the meter stands alone. Add the class `lg`
 * or `sm` for a thicker or a thinner bar.
 */
@Component({
  selector: 'app-meter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'meter',
    '[style.--v]': 'share()',
    '[attr.role]': "label() ? 'img' : null",
    '[attr.aria-label]': 'label() || null',
    '[attr.aria-hidden]': "label() ? null : 'true'",
  },
  template: `<i></i>`,
})
export class MeterComponent {
  readonly value = input.required<number>();
  /** The figure in words, for a meter with no figure in text beside it. */
  readonly label = input('');

  protected readonly share = computed(() => Math.min(100, Math.max(0, this.value())));
}
