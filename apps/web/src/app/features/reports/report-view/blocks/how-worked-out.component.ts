import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  DecimalPlaces,
  GroupLabels,
  OthersAverage,
  QuestionId,
} from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../../shared/ui';
import { workedOut } from './how-worked-out';

/**
 * "How this is worked out" beside one combined figure:
 * a disclosure that opens to the method, each group included with its number of
 * ratings, their total, its average and, under weights, its weight; the questions
 * under the mean of question averages; the groups not included; the arithmetic in
 * words; and how the exact average is rounded. Drawn from the figure's basis alone.
 * The preview offers it; the reader's report does not yet.
 */
@Component({
  selector: 'app-how-worked-out',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    @let shown = worked();
    <details>
      <summary>
        <app-icon name="computed" [size]="16" /><span
          >How this is worked out</span
        ><span class="vh">: {{ name() }} {{ others().basis.shown }}</span>
      </summary>
      <div class="body">
        @for (line of shown.method; track $index) {
          <p class="small">{{ line }}</p>
        }
        <div class="tbl-wrap flush">
          <table class="tbl">
            <caption class="vh">
              Groups in this average:
              {{
                name()
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">Group</th>
                <th scope="col" class="r">Ratings</th>
                <th scope="col" class="r">Added up</th>
                <th scope="col" class="r">Average</th>
                @if (shown.showWeights) {
                  <th scope="col" class="r">Weight</th>
                }
              </tr>
            </thead>
            <tbody>
              @for (group of shown.groups; track group.name) {
                <tr>
                  <th scope="row">{{ group.name }}</th>
                  <td class="r">{{ group.ratings }}</td>
                  <td class="r">{{ group.addedUp }}</td>
                  <td class="r">{{ group.figure }}</td>
                  @if (shown.showWeights) {
                    <td class="r">{{ group.weight }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (shown.questions.length) {
          <p class="label" [id]="id + '-q'">Question averages</p>
          <ul class="questions" [attr.aria-labelledby]="id + '-q'">
            @for (question of shown.questions; track $index) {
              <li>
                <span>{{ question.name }}</span
                ><span class="vh">: </span><b>{{ question.figure }}</b>
              </li>
            }
          </ul>
        }
        @if (shown.notIncluded.length) {
          <p class="label" [id]="id + '-n'">Not included</p>
          <ul class="not-included" [attr.aria-labelledby]="id + '-n'">
            @for (line of shown.notIncluded; track line) {
              <li>{{ line }}</li>
            }
          </ul>
        }
        <p class="arithmetic">{{ shown.arithmetic }}</p>
        @if (shown.rounding; as rounding) {
          <p class="small rounding">{{ rounding }}</p>
        }
      </div>
    </details>
  `,
  styles: `
    :host {
      display: block;
    }

    summary {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      min-height: var(--control-h, 44px);
      cursor: pointer;
      color: var(--royal-deep, var(--royal));
      font: var(--type-small);
      font-weight: 600;
      border-radius: var(--radius-sm, 6px);
    }

    summary:focus-visible {
      outline: 2px solid var(--focus, var(--royal));
      outline-offset: 2px;
    }

    .body {
      display: grid;
      gap: var(--space-2);
      margin-top: var(--space-2);
      padding: var(--space-3) var(--space-4);
      background: var(--paper-sunk);
      border-radius: var(--radius-sm, 6px);
      overflow-wrap: anywhere;
    }

    .body p {
      margin: 0;
    }

    .small {
      color: var(--ink-2);
    }

    ul {
      margin: 0;
      padding-left: var(--space-5);
    }

    .questions li {
      display: flex;
      justify-content: space-between;
      gap: var(--space-3);
    }

    .arithmetic {
      font-variant-numeric: tabular-nums;
      font-weight: 600;
      color: var(--ink);
    }

    td,
    b {
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class HowWorkedOutComponent {
  /** What the figure is, for the disclosure's name: "Overall", a map or a competency. */
  readonly name = input.required<string>();
  readonly others = input.required<OthersAverage>();
  readonly labels = input<GroupLabels | null>(null);
  readonly places = input<DecimalPlaces>(1);
  readonly questionName = input<(id: QuestionId) => string>((id) => id);

  protected readonly id = uniqueName('worked-out');

  protected readonly worked = computed(() =>
    workedOut(this.others(), {
      labels: this.labels(),
      places: this.places(),
      questionName: this.questionName(),
    }),
  );
}
