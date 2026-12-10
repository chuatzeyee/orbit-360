// THE ONE DRAWING OF A RESULT THAT IS NOT SHOWN. Every block hands a marker here and
// draws nothing of it itself. It takes the outcome and nothing else: there is no input
// for a figure, a count or a comment, and no setting for how it looks, so a design
// cannot dress a withheld result as anything but these words.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import { DESIGN_WORDS } from '../words';

/** What stands where a result would: withheld, or simply not there. */
export type Absent = 'WITHHELD' | 'NO_ANSWER' | 'NO_RESPONSE';

@Component({
  selector: 'app-dv-withheld',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'nv-n--words dv-held',
    '[attr.data-state]': "outcome() === 'WITHHELD' ? 'withheld' : 'none'",
  },
  template: `{{ words() }}`,
})
export class WithheldComponent {
  readonly outcome = input.required<Absent>();

  protected readonly words = computed(() => {
    switch (this.outcome()) {
      case 'WITHHELD':
        return DESIGN_WORDS.notShown;
      case 'NO_RESPONSE':
        return DESIGN_WORDS.noResponse;
      default:
        return DESIGN_WORDS.noRating;
    }
  });
}
