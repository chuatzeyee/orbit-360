import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { DotRow } from '../../../shared/ui';

/** Whose mark it is, in the fixed order of the groups. */
export type InstrumentMark = 'self' | 'manager' | 'peers' | 'reports';

/** One row of the Instrument dot plot: the rows the Luminous dot plot takes, with the direct reports' mark and the text sent. */
export interface InstrumentDotRow extends DotRow {
  readonly reports?: number | null;
  /** Each group's figure as the layout sends it, for the table; the mark's average only places it. */
  readonly texts?: Readonly<Partial<Record<InstrumentMark, string>>>;
  /** The others' figure as the layout sends it; the value to one place where none is given. */
  readonly othersText?: string;
  /** A word under the name, as the server sends it: "Blind spot", "Hidden strength". */
  readonly flag?: string;
  /** The row of all questions together, set in a heavier hand. */
  readonly strong?: boolean;
}

type Marked = InstrumentMark;

interface Mark {
  readonly of: Marked;
  readonly x: number;
}

interface Drawn {
  readonly row: InstrumentDotRow;
  readonly y: number;
  readonly span: { readonly x1: number; readonly x2: number } | null;
  readonly marks: readonly Mark[];
  readonly value: string;
}

const MARKED: readonly Marked[] = ['self', 'manager', 'peers', 'reports'];
const MARK_NAME: Readonly<Record<Marked, string>> = {
  self: 'Self',
  manager: 'Manager',
  peers: 'Peers',
  reports: 'Direct reports',
};

// The design's geometry: a 760 unit wide drawing, the
// names in a column at the left, the figure in a column at the right, 44 units a row.
const WIDTH = 760;
const RIGHT = 70;
const ROW = 44;
const TOP = 24;
const FOOT = 8;
const NAME_MIN = 120;
const NAME_MAX = 260;
const NAME_UNIT = 7;
const NAME_PAD = 16;
const DOT = 5;
const DIAMOND = 5;
const SQUARE = 4.5;

const markOf = (row: InstrumentDotRow, of: Marked): number | null =>
  row[of] ?? null;

/**
 * The dot plot of the Instrument look: one row for each
 * category, the self-rating a hollow navy ring, the manager a royal dot, the peers a
 * lavender diamond, the direct reports an amber square, a hairline span between the
 * lowest and the highest of them, and the others' figure at the right. The drawing is
 * hidden from assistive technology; the same figures stand in a table beside it.
 */
@Component({
  selector: 'app-instrument-dot-plot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="key" aria-hidden="true">
      @for (of of shown(); track of) {
        <li>
          <svg viewBox="-6 -6 12 12">
            @switch (of) {
              @case ('self') {
                <circle class="self" r="4.5" />
              }
              @case ('manager') {
                <circle class="manager" r="4.5" />
              }
              @case ('peers') {
                <rect class="peers" x="-4" y="-4" width="8" height="8" transform="rotate(45)" />
              }
              @case ('reports') {
                <rect class="reports" x="-4" y="-4" width="8" height="8" />
              }
            }
          </svg>
          {{ name(of) }}
        </li>
      }
    </ul>
    <div class="frame" aria-hidden="true">
      <svg class="dots" [attr.viewBox]="'0 0 ' + width + ' ' + height()" aria-hidden="true" focusable="false">
        @for (tick of ticks(); track tick) {
          <line class="grid" [attr.x1]="at(tick)" [attr.x2]="at(tick)" [attr.y1]="top - 6" [attr.y2]="height() - foot" />
          <text class="lbl axis" [attr.x]="at(tick)" [attr.y]="top - 10" text-anchor="middle">{{ tick }}</text>
        }
        <text class="lbl axis" [attr.x]="width" [attr.y]="top - 10" text-anchor="end">Others</text>
        @for (line of drawn(); track line.row.label) {
          <line class="row" [attr.x1]="left() - 12" [attr.x2]="width - right + 10" [attr.y1]="line.y + row / 2" [attr.y2]="line.y + row / 2" />
          <text class="lbl" [class.strong]="line.row.strong" x="0" [attr.y]="line.y + 4">{{ line.row.label }}</text>
          @if (line.row.flag) {
            <text class="lbl flag" x="0" [attr.y]="line.y + 18">{{ line.row.flag }}</text>
          }
          @if (line.span; as span) {
            <line class="span" [attr.x1]="span.x1" [attr.x2]="span.x2" [attr.y1]="line.y" [attr.y2]="line.y" />
          }
          @for (mark of line.marks; track mark.of) {
            @switch (mark.of) {
              @case ('reports') {
                <rect class="reports" [attr.x]="mark.x - square" [attr.y]="line.y - square" [attr.width]="square * 2" [attr.height]="square * 2" />
              }
              @case ('peers') {
                <rect class="peers" [attr.x]="mark.x - diamond" [attr.y]="line.y - diamond" [attr.width]="diamond * 2" [attr.height]="diamond * 2" [attr.transform]="'rotate(45 ' + mark.x + ' ' + line.y + ')'" />
              }
              @case ('manager') {
                <circle class="manager" [attr.cx]="mark.x" [attr.cy]="line.y" [attr.r]="dot" />
              }
              @case ('self') {
                <circle class="self" [attr.cx]="mark.x" [attr.cy]="line.y" [attr.r]="dot + 0.5" />
              }
            }
          }
          <text class="val" [class.strong]="line.row.strong" [attr.x]="width" [attr.y]="line.y + 5">{{ line.value }}</text>
        }
      </svg>
    </div>
    <!-- A table takes the width of its words whatever width it is given, so the box
         that hides it is a plain one around it and the page is never widened. -->
    <div class="vh">
      <table>
        <caption>{{ summary() }}</caption>
        <thead>
          <tr>
            <th scope="col">Category</th>
            @for (of of shown(); track of) {
              <th scope="col">{{ name(of) }}</th>
            }
            <th scope="col">Others</th>
          </tr>
        </thead>
        <tbody>
          @for (line of drawn(); track line.row.label) {
            <tr>
              <th scope="row">{{ line.row.label }}@if (line.row.flag) {, {{ line.row.flag }}}</th>
              @for (of of shown(); track of) {
                <td>{{ figure(line.row, of) }}</td>
              }
              <td>{{ line.value }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .key {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-4);
      margin: 0 0 var(--space-3);
      padding: 0;
      list-style: none;
      font: var(--type-small);
      color: var(--ink-2);
    }

    .key li {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .key svg {
      width: 12px;
      height: 12px;
    }

    // On a narrow screen the drawing scrolls sideways rather than shrink its text
    // below legibility; the table beside it is the copy assistive technology reads.
    .frame {
      overflow-x: auto;
    }

    .dots {
      display: block;
      width: 100%;
      min-width: 560px;
      height: auto;
      font-family: var(--font-body);
    }

    .grid {
      stroke: var(--rule);
    }

    .row {
      stroke: var(--rule);
    }

    .lbl {
      font-size: 13px;
      fill: var(--ink);
    }

    .lbl.axis {
      font-size: 11px;
      fill: var(--ink-3);
      font-variant-numeric: var(--numerals);
    }

    .lbl.flag {
      font-size: 11px;
      fill: var(--amber-deep);
    }

    .strong {
      font-weight: 500;
    }

    .self {
      fill: var(--paper-raised);
      stroke: var(--group-self);
      stroke-width: 1.5;
    }

    .manager {
      fill: var(--royal);
    }

    .peers {
      fill: var(--group-peer);
    }

    .reports {
      fill: var(--group-report);
    }

    .span {
      stroke: var(--rule-2);
      stroke-width: 1;
    }

    .val {
      font-size: 14px;
      fill: var(--ink);
      font-variant-numeric: var(--numerals);
      text-anchor: end;
    }

    @media (forced-colors: active) {
      .manager,
      .peers,
      .reports {
        fill: CanvasText;
      }

      .self {
        stroke: CanvasText;
      }
    }
  `,
})
export class InstrumentDotPlotComponent {
  readonly rows = input.required<readonly InstrumentDotRow[]>();
  readonly min = input(1);
  readonly max = input(5);
  /** What the dots show, in a sentence: the caption of the table that stands for them. */
  readonly summary = input.required<string>();

  protected readonly width = WIDTH;
  protected readonly right = RIGHT;
  protected readonly row = ROW;
  protected readonly top = TOP;
  protected readonly foot = FOOT;
  protected readonly dot = DOT;
  protected readonly diamond = DIAMOND;
  protected readonly square = SQUARE;

  /** The groups with a mark in any row, in the fixed order. */
  protected readonly shown = computed(() =>
    MARKED.filter((of) => this.rows().some((row) => markOf(row, of) !== null)),
  );

  protected readonly ticks = computed(() =>
    Array.from(
      { length: Math.max(0, Math.floor(this.max() - this.min())) + 1 },
      (_, index) => this.min() + index,
    ),
  );

  /** The width of the names' column, by the longest name, within bounds. */
  protected readonly left = computed(() => {
    const longest = Math.max(0, ...this.rows().map((row) => row.label.length));
    return Math.min(NAME_MAX, Math.max(NAME_MIN, longest * NAME_UNIT + NAME_PAD));
  });

  protected readonly height = computed(
    () => TOP + this.rows().length * ROW + FOOT,
  );

  protected readonly drawn = computed<readonly Drawn[]>(() =>
    this.rows().map((row, index) => this.draw(row, index)),
  );

  protected at(value: number): number {
    const span = Math.max(1e-9, this.max() - this.min());
    const share = Math.min(1, Math.max(0, (value - this.min()) / span));
    return this.left() + share * (WIDTH - this.left() - RIGHT);
  }

  protected name(of: Marked): string {
    return MARK_NAME[of];
  }

  /** A group's figure for the table: the text sent, or the value to one place where none is given. */
  protected figure(row: InstrumentDotRow, of: Marked): string {
    const value = markOf(row, of);
    return row.texts?.[of] ?? (value === null ? '' : value.toFixed(1));
  }

  private draw(row: InstrumentDotRow, index: number): Drawn {
    // Drawn last, the self-rating sits on top where marks meet.
    const marks = [...MARKED].reverse().flatMap((of) => {
      const value = markOf(row, of);
      return value === null ? [] : [{ of, x: this.at(value) }];
    });
    const xs = marks.map((mark) => mark.x);
    return {
      row,
      y: TOP + ROW * index + ROW / 2,
      span:
        marks.length > 1 ? { x1: Math.min(...xs), x2: Math.max(...xs) } : null,
      marks,
      value:
        row.othersText || (row.others === null ? '' : row.others.toFixed(1)),
    };
  }
}
