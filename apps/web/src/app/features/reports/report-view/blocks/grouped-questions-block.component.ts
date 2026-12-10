import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  CombinedFigureView,
  FigureRowView,
  GroupLabels,
  QuestionByQuestionBlockView,
} from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../../shared/ui';
import { BandLabelComponent } from './band-label.component';
import { cellOf, type GroupCell } from './by-rater-group-rows';
import { groupLabel } from './group-label';

/** One group's figure under a question, under the template's label. */
interface GroupShown {
  readonly label: string;
  readonly cell: GroupCell;
}

/** One question as drawn. */
interface QuestionShown {
  readonly key: string;
  readonly name: string;
  readonly others: GroupCell;
  readonly groups: readonly GroupShown[];
}

/**
 * One heading and the questions under it: a competency, or a map, whose
 * competencies follow it one heading level down. `name` is `null` where the
 * block is not grouped.
 */
interface CompetencyShown {
  readonly key: string;
  readonly name: string | null;
  readonly level: 3 | 4;
  readonly questions: readonly QuestionShown[];
}

/** The others' figure as the block shows it: its text, its band, or both; the marker; or "No rating". */
function othersCell(
  others: CombinedFigureView,
  block: QuestionByQuestionBlockView,
): GroupCell {
  if (others.outcome !== 'RELEASED') {
    return others.outcome === 'WITHHELD'
      ? { kind: 'NOT_SHOWN' }
      : { kind: 'NO_RATING' };
  }
  const band = block.showBand ? others.band : null;
  const text = block.showOthersFigure || band === null ? others.text : null;
  return { kind: 'FIGURE', text, band };
}

function questionOf(
  row: FigureRowView,
  block: QuestionByQuestionBlockView,
  labels: GroupLabels | null,
): QuestionShown {
  const showing = block.showBand ? 'FIGURES_AND_BANDS' : 'FIGURES';
  return {
    key: row.key,
    name: row.name,
    others: othersCell(row.others, block),
    groups: block.showGroupFigures
      ? row.groups.map((figure) => ({
          label: groupLabel(labels, figure.raterGroupType),
          cell: cellOf(figure, showing),
        }))
      : [],
  };
}

/**
 * The `QUESTION_BY_QUESTION` block under a template that groups its questions under
 * its competencies (and maps), or shows only some of their figures: a heading for each competency, and under it each question with the
 * others' figure, its band in words and colour, or both, as the block is set, and each
 * group's figure where it is shown. A question whose others' figure is absent carries
 * the not-shown marker, or "No rating" only where every group is identified and none
 * rated, as the server sends it. Every figure is the text sent.
 */
@Component({
  selector: 'app-grouped-questions-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BandLabelComponent, IconComponent, NgTemplateOutlet],
  host: { class: 'card', role: 'region', '[attr.aria-labelledby]': 'id' },
  template: `
    <div class="card-h">
      <span class="tile t-royal" aria-hidden="true"
        ><app-icon name="questions"
      /></span>
      <div class="h">
        <h2 class="item" [id]="id">{{ block().title }}</h2>
      </div>
    </div>
    <div class="card-b">
      @if (block().note; as note) {
        <p class="small none">{{ note }}</p>
      }
      @for (competency of competencies(); track competency.key) {
        <section
          [class]="
            competency.questions.length ? 'competency' : 'competency map'
          "
        >
          @if (competency.name) {
            @if (competency.level === 3) {
              <h3 class="label">{{ competency.name }}</h3>
            } @else {
              <h4 class="label">{{ competency.name }}</h4>
            }
          }
          @if (competency.questions.length) {
            <ul role="list">
              @for (question of competency.questions; track question.key) {
                <li>
                  <span class="name">{{ question.name }}</span
                  ><span class="vh">: </span>
                  <ng-container
                    *ngTemplateOutlet="
                      cellShown;
                      context: { $implicit: question.others }
                    "
                  />
                  @if (question.groups.length) {
                    <span class="groups">
                      @for (group of question.groups; track group.label) {
                        <span class="group"
                          ><span class="vh">, </span>{{ group.label }}
                          <ng-container
                            *ngTemplateOutlet="
                              cellShown;
                              context: { $implicit: group.cell }
                            "
                        /></span>
                      }
                    </span>
                  }
                </li>
              }
            </ul>
          }
        </section>
      }
    </div>

    <ng-template #cellShown let-cell>
      @switch (cell.kind) {
        @case ('FIGURE') {
          @if (cell.text) {
            <b class="fig">{{ cell.text }}</b>
          }
          @if (cell.band) {
            <app-band-label [band]="cell.band" />
          }
        }
        @case ('NOT_SHOWN') {
          <span class="held"
            ><app-icon name="withheld" [size]="14" />Not shown</span
          >
        }
        @default {
          <span class="soft">No rating</span>
        }
      }
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
    }

    .competency + .competency {
      margin-top: var(--space-5);
    }

    .map + .competency {
      margin-top: var(--space-2);
    }

    ul {
      display: grid;
      gap: var(--space-2);
      margin: var(--space-2) 0 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
      padding-bottom: var(--space-2);
      border-bottom: var(--border-hair);
      overflow-wrap: anywhere;
    }

    .name {
      flex: 1 1 14rem;
      color: var(--ink);
    }

    .fig {
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }

    .groups {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-4);
      flex-basis: 100%;
      color: var(--ink-2);
      font: var(--type-small);
    }

    .group {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .held,
    .soft,
    .none {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--ink-2);
    }
  `,
})
export class GroupedQuestionsBlockComponent {
  readonly block = input.required<QuestionByQuestionBlockView>();
  readonly labels = input<GroupLabels | null>(null);

  protected readonly id = uniqueName('grouped-questions');

  protected readonly competencies = computed((): readonly CompetencyShown[] => {
    const block = this.block();
    const labels = this.labels();
    if (!block.grouped) {
      return [
        {
          key: '',
          name: null,
          level: 3,
          questions: block.rows.map((row) => questionOf(row, block, labels)),
        },
      ];
    }
    const competencyOf = (
      row: FigureRowView,
      level: 3 | 4,
    ): CompetencyShown => ({
      key: row.key,
      name: row.name,
      level,
      questions: row.children.map((child) => questionOf(child, block, labels)),
    });
    return block.rows.flatMap((row): CompetencyShown[] =>
      row.itemKind === 'MAP'
        ? [
            { key: row.key, name: row.name, level: 3, questions: [] },
            ...row.children.map((child) => competencyOf(child, 4)),
          ]
        : [competencyOf(row, 3)],
    );
  });
}
