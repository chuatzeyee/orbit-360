import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  RateeReportDetail,
  ReportGroup,
  WhoRespondedBlockView,
} from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../shared/ui';
import { GROUP_GLYPH } from './group-glyph';
import { responded } from './report-sentences';

/** One arc of the ring, on a circle whose circumference is counted as 360. */
export interface Arc {
  readonly group: ReportGroup['raterGroupType'];
  readonly shown: boolean;
  /** The length drawn and the length left blank. */
  readonly dash: string;
  readonly offset: number;
}

// Each group has a quarter of the ring, in the fixed order from the top: self, manager,
// peers, direct reports. An arc is 80 of its quarter's 90 degrees.
const QUARTER: Readonly<Record<ReportGroup['raterGroupType'], number>> = {
  SELF: 0,
  MANAGER: 1,
  PEER: 2,
  DIRECT_REPORT: 3,
};
const SPAN = 80;

const BROKEN_LINE = Array.from({ length: 10 }, (_, dash) => dash * 8 + 2);

const arc = (
  group: ReportGroup['raterGroupType'],
  shown: boolean,
  from: number,
  length: number,
): Arc => ({
  group,
  shown,
  dash: `${length.toFixed(2)} ${(360 - length).toFixed(2)}`,
  offset: -Number(from.toFixed(2)),
});

/**
 * The ring of "Who responded": one segment for each response that is shown. A group
 * that is not shown is a thin broken line across its quarter, the same whatever lies
 * behind it, because its entry holds no count to draw. An identified
 * group without a response leaves its quarter empty.
 */
export function ringArcs(groups: readonly ReportGroup[]): readonly Arc[] {
  return groups.flatMap((group) => {
    const start = QUARTER[group.raterGroupType] * 90 - SPAN / 2;
    if (group.outcome === 'WITHHELD') {
      return BROKEN_LINE.map((from) =>
        arc(group.raterGroupType, false, start + from, 4),
      );
    }
    if (group.outcome === 'NO_RESPONSE') {
      return [];
    }
    const count = group.responseCount;
    const each = SPAN / count;
    const gap = count > 1 ? Math.min(3, each / 3) : 0;
    return Array.from({ length: count }, (_, index) =>
      arc(
        group.raterGroupType,
        true,
        start + index * each + gap / 2,
        each - gap,
      ),
    );
  });
}

/**
 * Who responded: for each rater group the cycle uses, the number of
 * responses of a shown group, the manager by name, "Not shown" and no number for a
 * group that is not shown, and that none was submitted for an identified group without
 * a response. The ring says nothing that the lines beside it do not. Where the
 * template asks for it, a shown group's line also carries the number of its released
 * comments under the template's label; the server sends none for a group that is not
 * shown or whose comments are withheld.
 */
@Component({
  selector: 'app-who-responded',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    class: 'card',
    role: 'region',
    '[attr.aria-labelledby]': 'id',
  },
  template: `
    <div class="card-h">
      <span class="tile t-lavender"><app-icon name="people" /></span>
      <div class="h"><h2 class="item" [id]="id">Who responded</h2></div>
    </div>
    <div class="card-b">
      <ul class="rr" [class.listed]="!arcs().length">
        @for (line of lines(); track line.type) {
          <li
            class="rr-l"
            [attr.data-group]="line.type"
            [class.held]="line.notShown"
          >
            <span class="gi" aria-hidden="true"
              ><app-icon
                [name]="line.notShown ? 'withheld' : line.glyph"
                [size]="14"
            /></span>
            <b>{{ line.name }}</b
            ><span class="vh">: </span>
            @if (line.notShown) {
              <span class="lock">{{ line.detail }}</span>
            } @else {
              <span class="det">{{ line.detail }}</span>
            }
            @if (line.comments !== null) {
              <span class="remarks"
                ><span class="vh">, </span>{{ commentLabel() }}
                {{ line.comments }}</span
              >
            }
          </li>
        }
        @if (arcs().length) {
          <li class="rr-ring" aria-hidden="true">
            <svg viewBox="0 0 132 132">
              @for (arc of arcs(); track $index) {
                <circle
                  [class.seg]="arc.shown"
                  [class.seg-held]="!arc.shown"
                  [attr.data-group]="arc.group"
                  cx="66"
                  cy="66"
                  r="56"
                  pathLength="360"
                  [attr.stroke-dasharray]="arc.dash"
                  [attr.stroke-dashoffset]="arc.offset"
                />
              }
            </svg>
            <span class="hub"
              ><b>{{ hub() }}</b
              ><small>counted</small></span
            >
          </li>
        }
      </ul>
    </div>
  `,
  styleUrl: './who-responded.component.scss',
})
export class WhoRespondedComponent {
  readonly report = input.required<RateeReportDetail>();
  /** The block of the layout; its released comments of each shown group, where the template asks for them. */
  readonly block = input<WhoRespondedBlockView | null>(null);

  protected readonly id = uniqueName('who-responded');
  protected readonly commentLabel = computed(
    () => this.block()?.commentLabel ?? '',
  );

  /** No ring where no group is shown: such a report draws no chart. */
  protected readonly arcs = computed(() => {
    const { groups } = this.report();
    return groups.some((group) => group.outcome === 'SHOWN')
      ? ringArcs(groups)
      : [];
  });

  /** At the centre of the ring: the responses counted, those of the shown groups. */
  protected readonly hub = computed(() =>
    this.report().groups.reduce(
      (sum, group) =>
        group.outcome === 'SHOWN' ? sum + group.responseCount : sum,
      0,
    ),
  );

  protected readonly lines = computed(() =>
    this.report().groups.map((group) => ({
      type: group.raterGroupType,
      notShown: group.outcome === 'WITHHELD',
      glyph: GROUP_GLYPH[group.raterGroupType],
      comments:
        this.block()?.commentCounts?.find(
          (entry) => entry.raterGroupType === group.raterGroupType,
        )?.count ?? null,
      ...responded(group),
    })),
  );
}
