// One figure, large: its label, the figure with the words of its scale, and the
// report's own sentences about what it covers. A block of four columns or fewer is
// set small, as the figure of a section; a wider one is the page's hero. The figure
// counts up where the block asks. A result that is not shown is the one stand-in.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type { BigNumberView } from '@orbit360/contract';
import { NeueCountComponent } from '../kit/neue-count.component';
import { blockIn } from './block-motion';
import { WithheldComponent } from './withheld.component';

/** A block this narrow or narrower is set small. */
const SMALL_MOST = 4;

@Component({
  selector: 'app-dv-big-number',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueCountComponent, WithheldComponent],
  host: {
    class: 'dv-big',
    '[class.dv-big--small]': 'small()',
    '[attr.data-in]': 'motion().part',
  },
  template: `
    @let shown = view();
    @let cell = shown.cell;
    @if (small()) {
      <p class="dv-big__figure">
        @if (cell.outcome === 'RELEASED') {
          <span class="nv-num">
            @if (counts()) {
              <app-neue-count [text]="cell.text" />
            } @else {
              {{ cell.text }}
            }
          </span>
        } @else {
          <app-dv-withheld [outcome]="cell.outcome" />
        }
        <!-- prettier-ignore -->
        <span class="nv-sub">{{ shown.label }}@if (cell.outcome === 'RELEASED' && shown.scaleWords; as scale) {<span>, {{ scale }}</span>}</span>
      </p>
    } @else {
      @if (shown.label) {
        <p class="nv-label">{{ shown.label }}</p>
      }
      @if (cell.outcome === 'RELEASED') {
        <p class="dv-big__figure">
          <span class="nv-num">
            @if (counts()) {
              <app-neue-count [text]="cell.text" />
            } @else {
              {{ cell.text }}
            }
          </span>
          @if (shown.scaleWords; as scale) {
            <span class="dv-big__scale">{{ scale }}</span>
          }
        </p>
        @if (cell.label; as label) {
          <p class="dv-big__words">{{ label }}</p>
        }
      } @else {
        <p class="dv-big__none"><app-dv-withheld [outcome]="cell.outcome" /></p>
      }
    }
    @if (shown.sentences.length) {
      <p class="dv-big__said">
        @for (sentence of shown.sentences; track $index) {
          <span>{{ sentence }}{{ ' ' }}</span>
        }
      </p>
    }
  `,
})
export class BigNumberBlockComponent {
  readonly view = input.required<BigNumberView>();

  protected readonly motion = computed(() => blockIn(this.view()));
  protected readonly small = computed(() => this.view().span <= SMALL_MOST);
  /** The figure counts up where the block asks and has an entrance at all. */
  protected readonly counts = computed(
    () => this.view().countUp && !this.motion().still,
  );
}
