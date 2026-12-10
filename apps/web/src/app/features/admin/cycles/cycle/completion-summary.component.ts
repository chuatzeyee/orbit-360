import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  CompletionFigures,
  CycleCompletionSummary,
} from '@orbit360/contract';
import { GroupChipComponent } from '../../../../shared/ui';
import { RATER_GROUP_MARK, RATER_GROUP_WORD } from '../cycle-labels';
import { COMPLETION, counted, outOf } from '../cycle-words';

/** A share of the whole, for drawing only: the figures in words are the server's. */
const share = (part: number, whole: number): number =>
  whole > 0 ? (part / whole) * 100 : 0;

/**
 * The completion of a cycle: a
 * donut of submitted and in progress round the count, a key with the four figures and
 * the rate as the server sent it, then each rater group with its chip and a stacked bar.
 * Statuses and counts, and nothing about what anyone answered. The browser
 * rounds nothing that it writes: the rate shown is `percentComplete`.
 */
@Component({
  selector: 'app-completion-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GroupChipComponent],
  template: `
    @let overall = completion().overall;
    @if (overall.totalCount === 0) {
      <p class="muted">{{ words.noAssignments }}</p>
    } @else {
      <div class="comp">
        <div class="donut" aria-hidden="true">
          <svg viewBox="0 0 36 36" focusable="false">
            <circle class="trk" cx="18" cy="18" r="15" />
            <circle
              class="val done"
              cx="18"
              cy="18"
              r="15"
              pathLength="100"
              [attr.stroke-dasharray]="done() + ' 100'"
            />
            <circle
              class="val part"
              cx="18"
              cy="18"
              r="15"
              pathLength="100"
              [attr.stroke-dasharray]="part() + ' 100'"
              [attr.stroke-dashoffset]="-done()"
            />
          </svg>
          <span class="c">
            <b>{{ overall.submittedCount }}</b>
            <span>of {{ overall.totalCount }} in</span>
          </span>
        </div>
        <div class="key">
          <dl class="figures">
            <div class="total">
              <dt>{{ words.total }}</dt>
              <dd class="num">{{ overall.totalCount }}</dd>
            </div>
            <div>
              <dt>
                <span class="swatch sub" aria-hidden="true"></span
                >{{ words.submitted }}
              </dt>
              <dd class="num">{{ overall.submittedCount }}</dd>
            </div>
            <div>
              <dt>
                <span class="swatch prog" aria-hidden="true"></span
                >{{ words.inProgress }}
              </dt>
              <dd class="num">{{ overall.inProgressCount }}</dd>
            </div>
            <div>
              <dt>
                <span class="swatch none" aria-hidden="true"></span
                >{{ words.notStarted }}
              </dt>
              <dd class="num">{{ overall.notStartedCount }}</dd>
            </div>
          </dl>
          @if (overall.percentComplete !== null) {
            <p class="rate">{{ words.rate(overall.percentComplete) }}</p>
          }
        </div>
      </div>

      <div class="groups">
        <table class="tbl compact">
          <caption class="vh">
            {{
              words.caption
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col">{{ words.group }}</th>
              <th scope="col" class="r">{{ words.submitted }}</th>
              <th scope="col" class="r col-2">{{ words.inProgress }}</th>
              <th scope="col" class="r col-2">{{ words.notStarted }}</th>
              <th scope="col" class="r">{{ words.complete }}</th>
            </tr>
          </thead>
          <tbody>
            @for (group of completion().groups; track group.raterGroupType) {
              <tr>
                <th scope="row" class="name">
                  <app-group-chip
                    [group]="mark[group.raterGroupType]"
                    [text]="label[group.raterGroupType]"
                  />
                  <span class="sub">{{ sub(group) }}</span>
                </th>
                <td class="r num">{{ submitted(group) }}</td>
                <td class="r soft col-2">{{ group.inProgressCount }}</td>
                <td class="r soft col-2">{{ group.notStartedCount }}</td>
                <td class="r bar-cell">
                  @if (group.percentComplete !== null) {
                    <span
                      class="stack"
                      aria-hidden="true"
                      [class]="'g-' + mark[group.raterGroupType]"
                    >
                      <i
                        [style.width.%]="
                          shareOf(group.submittedCount, group.totalCount)
                        "
                      ></i>
                      <i
                        class="part"
                        [style.width.%]="
                          shareOf(group.inProgressCount, group.totalCount)
                        "
                      ></i>
                    </span>
                    <b class="pct">{{ group.percentComplete }}%</b>
                  }
                </td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" class="name">{{ words.all }}</th>
              <td class="r num">{{ submitted(overall) }}</td>
              <td class="r col-2">{{ overall.inProgressCount }}</td>
              <td class="r col-2">{{ overall.notStartedCount }}</td>
              <td class="r bar-cell">
                @if (overall.percentComplete !== null) {
                  <span class="stack all" aria-hidden="true">
                    <i [style.width.%]="done()"></i>
                    <i class="part" [style.width.%]="part()"></i>
                  </span>
                  <b class="pct">{{ overall.percentComplete }}%</b>
                }
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    }
  `,
  styleUrl: './completion-summary.component.scss',
})
export class CompletionSummaryComponent {
  readonly completion = input.required<CycleCompletionSummary>();

  protected readonly words = COMPLETION;
  protected readonly label = RATER_GROUP_WORD;
  protected readonly mark = RATER_GROUP_MARK;
  protected readonly shareOf = share;

  protected readonly done = computed(() => {
    const { submittedCount, totalCount } = this.completion().overall;
    return share(submittedCount, totalCount);
  });
  protected readonly part = computed(() => {
    const { inProgressCount, totalCount } = this.completion().overall;
    return share(inProgressCount, totalCount);
  });

  protected submitted(figures: CompletionFigures): string {
    return outOf(figures.submittedCount, figures.totalCount);
  }

  /** What the columns a phone hides said, as one line of facts under the name. */
  protected sub(figures: CompletionFigures): string {
    return `${counted(figures.inProgressCount, 'in progress', 'in progress')}, ${counted(figures.notStartedCount, 'not started', 'not started')}`;
  }
}
