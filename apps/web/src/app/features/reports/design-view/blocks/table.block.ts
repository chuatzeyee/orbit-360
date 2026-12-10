// A table, in one of three ways: plain rows with a column a figure, each column
// aligned on its figures; a card a row; or rows with a bar inside each. Every figure is
// the report's text; a cell that is not shown is the one stand-in.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import type { DataRowView, TableView } from '@orbit360/contract';
import { DESIGN_NAV } from '../design-nav';
import { BandLabelComponent } from '../kit/band-label.component';
import { NeueCountComponent } from '../kit/neue-count.component';
import { NeuePairComponent } from '../kit/neue-pair.component';
import { DESIGN_WORDS } from '../words';
import { blockIn, stepOf } from './block-motion';
import { absentOf, isShown, placeOf, reasonsOf } from './data-shape';
import { TableBarsComponent } from './table-bars.component';
import { WithheldComponent } from './withheld.component';

@Component({
  selector: 'app-dv-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    BandLabelComponent,
    NeueCountComponent,
    NeuePairComponent,
    TableBarsComponent,
    WithheldComponent,
  ],
  host: { class: 'dv-data' },
  templateUrl: './table.block.html',
})
export class TableBlockComponent {
  readonly view = input.required<TableView>();

  protected readonly words = DESIGN_WORDS;
  protected readonly nav = inject(DESIGN_NAV, { optional: true });
  protected readonly motion = computed(() => blockIn(this.view()));
  /** Whether a card says a sentence: its name is then set as a title and the figure is in the sentence. */
  protected readonly said = computed(() =>
    this.view().rows.some((row) => row.sentence !== null),
  );
  protected readonly reasons = computed(() =>
    reasonsOf(this.view().columns, this.view().rows),
  );

  protected readonly isShown = isShown;
  protected readonly placeOf = placeOf;
  protected readonly absentOf = absentOf;

  protected step(at: number): number {
    return stepOf(this.motion().o, at);
  }

  protected open(row: DataRowView): void {
    if (row.page !== null) {
      this.nav?.open(row.page);
    }
  }
}
