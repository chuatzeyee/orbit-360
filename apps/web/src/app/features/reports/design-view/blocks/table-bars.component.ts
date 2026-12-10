// Rows with a bar inside each. With one figure a row it is a short list: the name, the
// mark on its track, the figure, and the row opens its subject's page where there is
// one. With a column a rater group it is a row a question in three parts: what was
// asked; the figure that leads the row with the person's own mark on the same track;
// and a line a group. A choice question has its options, a tick a time chosen.
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import type {
  ChoiceTallyView,
  DataRowView,
  DesignCellView,
  FigureView,
  TableView,
} from '@orbit360/contract';
import { DESIGN_NAV } from '../design-nav';
import { NeueBarComponent } from '../kit/neue-bar.component';
import { NeueCountComponent } from '../kit/neue-count.component';
import { NeuePairComponent } from '../kit/neue-pair.component';
import { NeueTicksComponent } from '../kit/neue-ticks.component';
import { DESIGN_WORDS } from '../words';
import { blockIn, stepOf } from './block-motion';
import {
  absentOf,
  isShown,
  placeOf,
  reasonsOf,
  shapeOf,
  ticksOf,
} from './data-shape';
import { WithheldComponent } from './withheld.component';

/** More questions than this and the rows are set closer. */
const DENSE_OVER = 5;
/** More rows than this and a short list is set closer. */
const MANY_OVER = 6;

@Component({
  selector: 'app-dv-table-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    NgTemplateOutlet,
    NeueBarComponent,
    NeueCountComponent,
    NeuePairComponent,
    NeueTicksComponent,
    WithheldComponent,
  ],
  host: { class: 'dv-bars' },
  templateUrl: './table-bars.component.html',
})
export class TableBarsComponent {
  readonly view = input.required<TableView | FigureView>();

  protected readonly words = DESIGN_WORDS;
  protected readonly nav = inject(DESIGN_NAV, { optional: true });
  protected readonly motion = computed(() => blockIn(this.view()));
  protected readonly shape = computed(() => shapeOf(this.view().columns));
  /** A row a question in three parts, where the columns are rater groups. */
  protected readonly detailed = computed(
    () =>
      this.shape().groups.length > 0 ||
      this.view().rows.some((row) => row.choices !== null),
  );
  protected readonly dense = computed(
    () => this.view().rows.length > DENSE_OVER,
  );
  protected readonly many = computed(() => this.view().rows.length > MANY_OVER);
  protected readonly reasons = computed(() =>
    reasonsOf(this.view().columns, this.view().rows),
  );

  protected readonly isShown = isShown;
  protected readonly placeOf = placeOf;
  protected readonly absentOf = absentOf;
  protected readonly ticksOf = ticksOf;

  protected step(at: number): number {
    return stepOf(this.motion().o, at);
  }

  /** The cell of a row that leads it; `undefined` where the table has no such column. */
  protected leadOf(row: DataRowView): DesignCellView | undefined {
    const { lead } = this.shape();
    return lead === null ? undefined : row.cells[lead];
  }

  protected selfAt(row: DataRowView): number | null {
    const { self } = this.shape();
    return self === null ? null : placeOf(row.cells[self]);
  }

  /** The tallies of an option that are shown; a group with none shown is said once, after the options. */
  protected shownOf(tallies: readonly ChoiceTallyView[]): ChoiceTallyView[] {
    return tallies.filter((tally) => isShown(tally.cell));
  }

  /** The groups of a choice question with no count shown for any option, each once. */
  protected absentIn(row: DataRowView): readonly ChoiceTallyView[] {
    const first = row.choices?.[0]?.tallies ?? [];
    return first.filter(
      (tally) =>
        !(row.choices ?? []).some((option) =>
          option.tallies.some(
            (other) =>
              other.raterGroupType === tally.raterGroupType &&
              isShown(other.cell),
          ),
        ),
    );
  }

  protected open(page: string | null): void {
    if (page !== null) {
      this.nav?.open(page);
    }
  }
}
