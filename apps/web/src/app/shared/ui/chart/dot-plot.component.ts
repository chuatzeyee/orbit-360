import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { SegmentedComponent } from '../segmented/segmented.component';

/** One category of a report: each group's average, null where it has none to show. */
export interface DotRow {
  readonly label: string;
  /** Others' average (manager and peers, as the report counts it). */
  readonly others: number | null;
  readonly manager?: number | null;
  readonly peers?: number | null;
  readonly self?: number | null;
}

/** A gap of at least this between self and others is flagged. */
export const GAP_FLAG = 1;

const MINUS = '−';

/**
 * The dot plot of a report: one row per
 * category, sorted by others' average, highest first; a range bar between the lowest
 * and highest marker; the manager a filled circle, the peers a filled diamond, self a
 * hollow ring; others' average as a figure at the right; a "Blind spot" pill where self
 * stands a point or more above others, "Hidden strength" a point or more below. Every
 * group keeps shape and colour. A Dots / Table control switches to a table, which is
 * the accessible equivalent; the dots are one image with a summary.
 */
@Component({
  selector: 'app-dot-plot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, SegmentedComponent],
  templateUrl: './dot-plot.component.html',
  styleUrl: './dot-plot.component.scss',
})
export class DotPlotComponent {
  readonly rows = input.required<readonly DotRow[]>();
  readonly min = input(1);
  readonly max = input(5);
  /** What the dots show, in a sentence, for assistive technology. */
  readonly summary = input.required<string>();
  /** Keep the given order instead of sorting by others' average. */
  readonly keepOrder = input(false);

  protected readonly view = signal<string>('dots');
  protected readonly views = [
    { value: 'dots', label: 'Dots', icon: 'chart' as const },
    { value: 'table', label: 'Table', icon: 'table' as const },
  ];

  protected readonly ticks = computed(() =>
    Array.from(
      { length: this.max() - this.min() + 1 },
      (_, i) => this.min() + i,
    ),
  );

  protected readonly sorted = computed(() => {
    const rows = [...this.rows()];
    if (this.keepOrder()) return rows;
    return rows.sort(
      (a, b) => (b.others ?? -Infinity) - (a.others ?? -Infinity),
    );
  });

  protected readonly hasSelf = computed(() =>
    this.rows().some((r) => r.self != null),
  );
  protected readonly hasManager = computed(() =>
    this.rows().some((r) => r.manager != null),
  );
  protected readonly hasPeers = computed(() =>
    this.rows().some((r) => r.peers != null),
  );

  protected at(value: number): number {
    return (
      ((value - this.min()) / Math.max(1e-9, this.max() - this.min())) * 100
    );
  }

  protected range(row: DotRow): { from: number; to: number } | null {
    const marks = [row.manager, row.peers, row.self].filter(
      (v): v is number => v != null,
    );
    if (marks.length < 2) return null;
    return {
      from: this.at(Math.min(...marks)),
      to: this.at(Math.max(...marks)),
    };
  }

  protected flag(row: DotRow): 'blind-spot' | 'hidden-strength' | null {
    if (row.self == null || row.others == null) return null;
    const gap = row.self - row.others;
    if (gap >= GAP_FLAG) return 'blind-spot';
    if (gap <= -GAP_FLAG) return 'hidden-strength';
    return null;
  }

  protected figure(value: number | null | undefined): string {
    return value == null ? '' : value.toFixed(1).replace('-', MINUS);
  }
}
