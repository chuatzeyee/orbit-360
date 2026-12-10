import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { QuestionType } from '@orbit360/contract';
import { IconComponent, type IconName } from '../../../../shared/ui';
import type { DraftQuestion } from '../draft/draft-model';
import { QUESTION_TYPE_LABEL } from '../interim/survey-labels';

/** The icon of each question type. */
export const QUESTION_TYPE_ICON: Readonly<Record<QuestionType, IconName>> = {
  RATING: 'rating',
  TEXT: 'text-answer',
  MCQ: 'choice',
};

/** The type in words, with the range of a rating: "Rating, 1 to 5". */
export function typeWords(question: DraftQuestion): string {
  const words = QUESTION_TYPE_LABEL[question.type];
  if (question.type !== 'RATING') return words;
  const { min, max } = question.scale;
  return Number.isFinite(min) && Number.isFinite(max) ? `${words}, ${min} to ${max}` : words;
}

/**
 * What a question is, as a row of pills: its type
 * with the range of a rating, its category, whether it is required, and whether it has
 * wording of its own for a self-assessment. Each pill is an icon and words.
 */
@Component({
  selector: 'app-question-facts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'facts' },
  template: `
    @let q = question();
    <span class="pill t-iris"><app-icon [name]="icon()" [size]="14" />{{ type() }}</span>
    @if (q.category.trim(); as category) {
      <span class="pill outline"><app-icon name="category" [size]="14" />{{ category }}</span>
    }
    <span class="pill outline"><app-icon name="required" [size]="14" />{{ q.isRequired ? 'Required' : 'Optional' }}</span>
    @if (q.selfText?.trim()) {
      <span class="pill t-lavender"><app-icon name="group-self" [size]="14" />Self-assessment wording</span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      min-width: 0;
    }

    .pill {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  `,
})
export class QuestionFactsComponent {
  readonly question = input.required<DraftQuestion>();

  protected readonly icon = computed(() => QUESTION_TYPE_ICON[this.question().type]);
  protected readonly type = computed(() => typeWords(this.question()));
}
