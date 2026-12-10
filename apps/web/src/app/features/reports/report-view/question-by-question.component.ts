import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  ChoiceCell,
  FigureRowView,
  QuestionByQuestionBlockView,
  ChoiceQuestionResults,
  QuestionResults,
  RateeReportDetail,
  RatingCell,
  RatingQuestionResults,
  WithheldMarker,
} from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../shared/ui';
import { groupText, othersText } from './layout-find';
import { questionOthers } from './report-sentences';
import { GROUP_NAME } from './stand-ins/group-words';
import { NotShownComponent } from './stand-ins/not-shown.component';

/** One rater group's line under a question: its figures, the notice in their place, or no answer. */
type Line<Shown> = {
  readonly name: string;
  readonly group: RatingCell['raterGroupType'];
} & (
  | ({ readonly kind: 'SHOWN' } & Shown)
  | { readonly kind: 'NOT_SHOWN'; readonly marker: WithheldMarker }
  | { readonly kind: 'NO_ANSWER' }
);

type RatingLine = Line<{
  readonly average: string;
  readonly answers: number;
  readonly share: number;
}>;
type ChoiceLine = Line<{
  readonly answers: number;
  readonly options: readonly {
    readonly text: string;
    readonly count: number;
    readonly share: number;
  }[];
}>;

type Asked = Pick<QuestionResults, 'id' | 'title' | 'text' | 'category'>;
type Listed = Asked &
  (
    | {
        readonly type: 'RATING';
        readonly lines: readonly RatingLine[];
        readonly others: readonly string[];
        readonly spread: Spread;
      }
    | {
        readonly type: 'MCQ';
        readonly lines: readonly ChoiceLine[];
        readonly several: boolean;
      }
    | { readonly type: 'TEXT' }
  );

/** One group's line under a rating question, its average the text of the layout's row. */
function ratingLine(
  cell: RatingCell,
  { min, max }: RatingQuestionResults['scale'],
  row: FigureRowView | undefined,
): RatingLine {
  const name = GROUP_NAME[cell.raterGroupType];
  const group = cell.raterGroupType;
  const average = row ? groupText(row.groups, cell.raterGroupType) : null;
  if (cell.outcome === 'RELEASED' && average !== null) {
    return {
      name,
      group,
      kind: 'SHOWN',
      average,
      answers: cell.answerCount,
      share: max > min ? ((cell.average - min) / (max - min)) * 100 : 0,
    };
  }
  return cell.outcome === 'WITHHELD'
    ? { name, group, kind: 'NOT_SHOWN', marker: cell }
    : { name, group, kind: 'NO_ANSWER' };
}

/** Each shown group's count for every value of a rating question's scale. */
interface Spread {
  readonly values: readonly number[];
  readonly rows: readonly {
    readonly name: string;
    readonly counts: readonly number[];
  }[];
}

function spreadOf(question: RatingQuestionResults): Spread {
  const { min, max } = question.scale;
  const values = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const rows = question.cells.flatMap((cell) =>
    cell.outcome === 'RELEASED'
      ? [
          {
            name: GROUP_NAME[cell.raterGroupType],
            counts: values.map(
              (value) =>
                cell.distribution.find((entry) => entry.value === value)
                  ?.count ?? 0,
            ),
          },
        ]
      : [],
  );
  return { values, rows };
}

/** An option's count and its share of those who answered, 0 to 100. */
function counted(count: number, answers: number) {
  return { count, share: answers > 0 ? (count / answers) * 100 : 0 };
}

function choiceLine(
  cell: ChoiceCell,
  { options }: ChoiceQuestionResults,
): ChoiceLine {
  const name = GROUP_NAME[cell.raterGroupType];
  const group = cell.raterGroupType;
  if (cell.outcome === 'RELEASED') {
    return {
      name,
      group,
      kind: 'SHOWN',
      answers: cell.answerCount,
      options: options.map((option) => ({
        text: option.text,
        ...counted(
          cell.optionCounts.find((entry) => entry.optionId === option.id)
            ?.count ?? 0,
          cell.answerCount,
        ),
      })),
    };
  }
  return cell.outcome === 'WITHHELD'
    ? { name, group, kind: 'NOT_SHOWN', marker: cell }
    : { name, group, kind: 'NO_ANSWER' };
}

function listed(
  question: QuestionResults,
  rows: ReadonlyMap<string, FigureRowView>,
): Listed {
  const { id, title, text, category } = question;
  if (question.type === 'RATING') {
    const row = rows.get(id);
    return {
      id,
      // The template's short label where it sets one: the row's name.
      title: row?.name ?? title,
      text,
      category,
      type: 'RATING',
      lines: question.cells.map((cell) =>
        ratingLine(cell, question.scale, row),
      ),
      others: questionOthers(question, othersText(row)),
      spread: spreadOf(question),
    };
  }
  return question.type === 'MCQ'
    ? {
        id,
        title,
        text,
        category,
        type: 'MCQ',
        lines: question.cells.map((cell) => choiceLine(cell, question)),
        several: question.allowsMultiple,
      }
    : { id, title, text, category, type: 'TEXT' };
}

/**
 * The `QUESTION_BY_QUESTION` block, every figure the
 * text of the block's rows: every question of the survey version, in the
 * version's order and with its wording. A rating question gives each shown group's
 * average and number of answers; a multiple-choice question the number who chose each
 * option; a text question points to its comments. A result that is not shown is the
 * notice in its own line, and a kind of result that does not apply to a question is
 * never described as not shown.
 */
@Component({
  selector: 'app-question-by-question',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, NotShownComponent],
  host: { role: 'region', '[attr.aria-labelledby]': 'id' },
  template: `
    <div class="qh">
      <span class="tile t-royal" aria-hidden="true"><app-icon name="questions" /></span>
      <div>
        <h2 class="title" [id]="id">{{ block().title }}</h2>
      </div>
    </div>
    @if (block().note; as note) {
      <p class="small note">{{ note }}</p>
    }
    <ol class="qgrid" role="list">
      @for (question of questions(); track question.id; let i = $index) {
        <li class="card q" [class.wide]="question.type === 'MCQ'">
          <div class="q-top">
            <span class="qn" aria-hidden="true">Q{{ i + 1 }}</span>
            @if (question.category) {
              <span class="pill outline"
                ><app-icon name="category" [size]="14" />{{ question.category }}</span
              >
            }
          </div>
          <h3 class="item">{{ question.title }}</h3>
          <p class="asked">{{ question.text }}</p>
          @switch (question.type) {
            @case ('RATING') {
              <div class="tbl-wrap flush">
                <table class="tbl">
                  <caption class="vh">
                    {{
                      question.title
                    }}: average and number of answers, by rater group
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Rater group</th>
                      <th scope="col" class="r">Average</th>
                      <th scope="col" class="r">Answers</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (line of question.lines; track line.name) {
                      <tr>
                        <th scope="row" class="name">{{ line.name }}</th>
                        @switch (line.kind) {
                          @case ('SHOWN') {
                            <td class="r strong">
                              <span
                                class="qbar"
                                aria-hidden="true"
                                [attr.data-group]="line.group"
                                ><i [style.width.%]="line.share"></i></span
                              >{{ line.average }}
                            </td>
                            <td class="r soft">{{ line.answers }}</td>
                          }
                          @case ('NOT_SHOWN') {
                            <td colspan="2">
                              <app-not-shown
                                [marker]="line.marker"
                                [compact]="line.marker.reason === 'TOO_FEW_RESPONSES'"
                              />
                            </td>
                          }
                          @default {
                            <td colspan="2" class="soft">No answer</td>
                          }
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="small beneath">{{ question.others.join(' ') }}</p>
              @if (block().showDistributions && question.spread.rows.length) {
                <div class="tbl-wrap flush">
                  <table class="tbl spread">
                    <caption class="small">
                      How many gave each rating, by rater group
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Rater group</th>
                        @for (value of question.spread.values; track value) {
                          <th scope="col" class="r">{{ value }}</th>
                        }
                      </tr>
                    </thead>
                    <tbody>
                      @for (row of question.spread.rows; track row.name) {
                        <tr>
                          <th scope="row" class="name">{{ row.name }}</th>
                          @for (count of row.counts; track $index) {
                            <td class="r soft">{{ count }}</td>
                          }
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            }
            @case ('MCQ') {
              <!-- The groups side by side, each a column of options: a table whose rows
                   are laid out as a grid, so it names its roles itself. -->
              <div class="tbl-wrap flush">
                <table class="tbl choice" role="table">
                  <caption class="vh">
                    {{
                      question.title
                    }}: the number who chose each option, by rater group
                  </caption>
                  <thead class="vh" role="rowgroup">
                    <tr role="row">
                      <th role="columnheader" scope="col">Option</th>
                      <th role="columnheader" scope="col" class="r">Chose it</th>
                    </tr>
                  </thead>
                  @for (line of question.lines; track line.name) {
                    <tbody role="rowgroup" [attr.data-group]="line.group">
                      <tr role="row">
                        <th role="rowheader" scope="rowgroup" colspan="2" class="group">
                          <span class="gdot" aria-hidden="true"></span>{{ line.name }}
                          @if (line.kind === 'SHOWN') {
                            <span class="answered"
                              >{{ line.answers }} answered</span
                            >
                          }
                        </th>
                      </tr>
                      @switch (line.kind) {
                        @case ('SHOWN') {
                          @for (option of line.options; track $index) {
                            <tr role="row" [class.zero]="!option.count">
                              <th role="rowheader" scope="row">{{ option.text }}</th>
                              <td role="cell" class="r">
                                <span class="obar" aria-hidden="true"
                                  ><i [style.width.%]="option.share"></i></span
                                >{{ option.count }}
                              </td>
                            </tr>
                          }
                        }
                        @case ('NOT_SHOWN') {
                          <tr role="row">
                            <td role="cell" colspan="2">
                              <app-not-shown
                                [marker]="line.marker"
                                [compact]="line.marker.reason === 'TOO_FEW_RESPONSES'"
                              />
                            </td>
                          </tr>
                        }
                        @default {
                          <tr role="row">
                            <td role="cell" colspan="2" class="soft">No answer</td>
                          </tr>
                        }
                      }
                    </tbody>
                  }
                </table>
              </div>
              @if (question.several) {
                <p class="small beneath">
                  Several options could be chosen, so counts can add up to more
                  than the answers.
                </p>
              }
            }
            @default {
              <p class="small beneath">
                See Comments, below.
              </p>
            }
          }
        </li>
      }
    </ol>
  `,
  styleUrl: './question-by-question.component.scss',
})
export class QuestionByQuestionComponent {
  readonly block = input.required<QuestionByQuestionBlockView>();
  readonly report = input.required<RateeReportDetail>();

  protected readonly id = uniqueName('questions');
  protected readonly questions = computed(() => {
    const rows = new Map(this.block().rows.map((row) => [row.key, row]));
    const asked = new Set<string>(this.block().questionIds);
    return this.report()
      .questions.filter((question) => asked.has(question.id))
      .map((question) => listed(question, rows));
  });
}
