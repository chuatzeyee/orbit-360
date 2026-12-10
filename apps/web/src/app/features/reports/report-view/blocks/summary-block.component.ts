import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  RateeReportDetail,
  SummaryBlockView,
} from '@orbit360/contract';
import { IconComponent, StatTileComponent } from '../../../../shared/ui';
import { OverallFigureComponent } from '../overall-figure.component';
import { GROUP_NAME } from '../stand-ins/group-words';

/**
 * The `SUMMARY` block: the overall
 * average with its gauge and its sentence, the self-rating with how far others'
 * average is from it, the responses counted with the written comments, and how many
 * of the cycle's groups are shown. Every figure and word is the block's, as the
 * server sends it: nothing here rounds or compares.
 */
@Component({
  selector: 'app-summary-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, OverallFigureComponent, StatTileComponent],
  template: `
    @let key = block();
    <article class="card overall rise" style="--n: 1">
      <div class="top">
        <span class="overline">Overall, others</span>
        <span class="tile sm t-royal"
          ><app-icon name="gauge" [size]="16"
        /></span>
      </div>
      <div class="overall-body">
        <app-overall-figure [summary]="key" [report]="report()" />
        @if (key.othersOnScale !== null) {
          <svg class="gauge" viewBox="0 0 120 66" aria-hidden="true">
            <path class="g-trk" d="M10 60a50 50 0 0 1 100 0" pathLength="100" />
            <path
              class="g-val"
              d="M10 60a50 50 0 0 1 100 0"
              pathLength="100"
              [attr.stroke-dasharray]="key.othersOnScale * 100 + ' 100'"
            />
          </svg>
        }
      </div>
    </article>
    <app-stat-tile
      class="rise"
      style="--n: 2"
      label="Self-rating"
      icon="group-self"
      tone="lavender"
      emptyText="No self-rating"
      [value]="selfText()"
      [unit]="'of ' + (key.scale?.max ?? 0)"
    >
      @if (key.difference; as difference) {
        @if (difference.direction === null) {
          <span class="tf"
            ><app-icon name="check" [size]="14" />{{ difference.words }}</span
          >
        } @else {
          @let higher = difference.direction === 'SELF_BELOW';
          <span class="tf stack"
            ><span class="delta" [class.down]="!higher"
              ><app-icon
                [name]="higher ? 'move-up' : 'move-down'"
                [size]="14"
              />{{ difference.text }}</span
            >
            {{ difference.words }}</span
          >
        }
      }
    </app-stat-tile>
    <app-stat-tile
      class="rise"
      style="--n: 3"
      label="Responses"
      icon="comment"
      tone="emerald"
      unit="counted"
      [value]="key.responses"
    >
      <span class="tf">
        @if (key.commentCount) {
          <app-icon name="quote" [size]="14" />Comments: {{ key.commentCount }}
        } @else {
          <app-icon name="people" [size]="14" />From the groups shown
        }
      </span>
    </app-stat-tile>
    <app-stat-tile
      class="rise"
      style="--n: 4"
      label="Groups shown"
      icon="withheld"
      [tone]="
        withheld()
          ? 'rose'
          : key.groupsShown < key.groupsUsed
            ? 'amber'
            : 'emerald'
      "
      [value]="key.groupsShown"
      [unit]="'of ' + key.groupsUsed"
    >
      <span class="tf">
        @if (withheld()) {
          <app-icon name="move-down" [size]="14" />See the note below
        } @else if (unanswered()) {
          <app-icon name="info" [size]="14" />No answers from:
          {{ unanswered() }}
        } @else {
          <app-icon name="anonymity" [size]="14" />Every group shown
        }
      </span>
    </app-stat-tile>
  `,
  styleUrl: './summary-block.component.scss',
})
export class SummaryBlockComponent {
  readonly block = input.required<SummaryBlockView>();
  readonly report = input.required<RateeReportDetail>();

  protected readonly selfText = computed(() => {
    const self = this.block().self;
    return self?.outcome === 'RELEASED' ? self.text : null;
  });

  /** Whether a group is kept private, which the banner under the figures explains. */
  protected readonly withheld = computed(() =>
    this.report().groups.some((group) => group.outcome === 'WITHHELD'),
  );

  /** The groups the cycle uses that sent no answer, by name. */
  protected readonly unanswered = computed(() =>
    this.report()
      .groups.filter((group) => group.outcome === 'NO_RESPONSE')
      .map((group) => GROUP_NAME[group.raterGroupType])
      .join(', '),
  );
}
