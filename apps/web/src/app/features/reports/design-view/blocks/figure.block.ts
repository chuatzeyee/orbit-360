// A figure, in one of four types: horizontal bars, a dot plot with the person's own
// mark, a tally of ticks, a ring. A mark is placed by a share the report gives, which
// is never printed; every figure printed is the report's text. A cell that is not shown
// has no mark at all and the one stand-in where its figure would be.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type {
  DataRowView,
  DesignCellView,
  FigureView,
} from '@orbit360/contract';
import { NeueCountComponent } from '../kit/neue-count.component';
import { NeueTicksComponent } from '../kit/neue-ticks.component';
import { blockIn, stepOf } from './block-motion';
import { absentOf, isShown, placeOf, ticksOf } from './data-shape';
import { WithheldComponent } from './withheld.component';

/** The ticks of a share: two rows of ten, a tick a twentieth. */
const SHARE_TICKS = 20;
/** The circumference of the ring's path, whose radius is 42 of its 100 units. */
const RING_LENGTH = 2 * Math.PI * 42;

@Component({
  selector: 'app-dv-figure',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueCountComponent, NeueTicksComponent, WithheldComponent],
  host: { class: 'dv-data dv-figure', '[attr.data-type]': 'view().type' },
  templateUrl: './figure.block.html',
})
export class FigureBlockComponent {
  readonly view = input.required<FigureView>();

  protected readonly motion = computed(() => blockIn(this.view()));
  /** One row alone: its name is the page's to say, and the legend carries the figures. */
  protected readonly single = computed(() => this.view().rows.length === 1);
  protected readonly shareTicks = Array.from(
    { length: SHARE_TICKS },
    (_, at) => at,
  );
  protected readonly ringLength = RING_LENGTH;

  protected readonly isShown = isShown;
  protected readonly placeOf = placeOf;
  protected readonly absentOf = absentOf;
  protected readonly ticksOf = ticksOf;

  protected step(at: number): number {
    return stepOf(this.motion().o, at);
  }

  protected isSelf(column: number): boolean {
    return this.view().columns[column]?.key === 'SELF';
  }

  /** Whether any cell of a row has a mark to place. */
  protected anyPlaced(row: DataRowView): boolean {
    return row.cells.some((cell) => placeOf(cell) !== null);
  }

  /** How many of a share's ticks are lit. */
  protected lit(cell: DesignCellView): number {
    return Math.round((placeOf(cell) ?? 0) * SHARE_TICKS);
  }

  /** The dash that draws a ring's arc as far as its share. */
  protected arc(cell: DesignCellView): string {
    const share = Math.min(1, Math.max(0, placeOf(cell) ?? 0));
    return `${share * RING_LENGTH} ${RING_LENGTH}`;
  }
}
