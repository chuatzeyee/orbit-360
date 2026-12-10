import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import {
  type AssignmentId,
  type RatingDisplay,
  type SurveyQuestion,
} from '@orbit360/contract';
import { AnswerCellComponent } from '../../../shared/ui';
import {
  type AnswerValue,
  NO_ANSWER,
  isAnswered,
  rating,
} from '../form/answers';
import { ChoiceAnswerComponent } from '../form/question/choice-answer.component';
import { FORM } from '../words';
import { type Reviewee, fieldIdOf } from './review-session.state';
import { ReviewSessionStore } from './review-session.store';
import { REVIEW_SESSION } from './words';

// The rating displays this build draws. A value outside them reaches the form only
// from a survey version published by a later build.
const DRAWN: readonly RatingDisplay[] = ['STARS', 'NUMERIC', 'SLIDER'];

/**
 * A rating or multiple-choice question, answered once for each reviewee:
 * one answer cell for each member, in the order of their positions. The cells are
 * columns on a wide sheet and rows on a narrow one, in the same order in the document
 * either way. Each value is bound to the store by assignment and
 * question, so a choice in one cell cannot reach another.
 */
@Component({
  selector: 'app-answer-grid',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AnswerCellComponent, ChoiceAnswerComponent],
  styleUrl: './answer-grid.component.scss',
  template: `
    @let asked = question();
    @for (reviewee of store.reviewees(); track reviewee.assignmentId) {
      @let id = reviewee.assignmentId;
      @if (asked.type === 'RATING' && isDrawn(asked.ratingDisplay)) {
        <app-answer-cell
          [person]="reviewee.name"
          [who]="reviewee.position"
          [display]="asked.ratingDisplay"
          [round]="true"
          [label]="label(reviewee)"
          [min]="asked.scale.min"
          [max]="asked.scale.max"
          [minLabel]="asked.scale.minLabel ?? ''"
          [maxLabel]="asked.scale.maxLabel ?? ''"
          [value]="store.value(id, asked.id).numericValue"
          (valueChange)="rate(id, $event)"
          [invalid]="store.needs(id, asked.id)"
          [readonly]="!store.canAnswer(id)"
          [fieldId]="fieldId(id)"
        />
      } @else if (asked.type === 'MCQ') {
        <app-answer-cell
          [person]="reviewee.name"
          [who]="reviewee.position"
          [caption]="chosen(id)"
        >
          <div [id]="fieldId(id)">
            <app-choice-answer
              [question]="asked"
              [label]="label(reviewee)"
              [value]="store.value(id, asked.id)"
              (valueChange)="store.answer(id, asked.id, $event)"
              [error]="store.needs(id, asked.id) ? words.answerNeeded : ''"
              [readonly]="!store.canAnswer(id)"
              [describedBy]="describedBy()"
              [who]="reviewee.position"
            />
          </div>
        </app-answer-cell>
      } @else {
        <app-answer-cell
          [person]="reviewee.name"
          [who]="reviewee.position"
          [caption]="cannotBeShown"
        />
      }
    }
  `,
})
export class AnswerGridComponent {
  readonly question = input.required<SurveyQuestion>();
  /** The `id` of the line that says whether an answer is required. */
  readonly describedBy = input('');

  protected readonly store = inject(ReviewSessionStore);
  protected readonly words = FORM;
  protected readonly cannotBeShown = REVIEW_SESSION.cannotBeShownHere;

  protected isDrawn(display: RatingDisplay): boolean {
    return DRAWN.includes(display);
  }

  /** The control's accessible name: the reviewee's full name, then the question as asked of a rater. */
  protected label(reviewee: Reviewee): string {
    return `${reviewee.name}: ${this.question().text}`;
  }

  protected fieldId(assignmentId: AssignmentId): string {
    return fieldIdOf(assignmentId, this.question().id);
  }

  protected rate(assignmentId: AssignmentId, value: number | null): void {
    this.store.answer(
      assignmentId,
      this.question().id,
      value === null ? NO_ANSWER : rating(value),
    );
  }

  /** Under a reviewee's options: that nothing is chosen yet. A chosen option says so itself. */
  protected chosen(assignmentId: AssignmentId): string {
    const question = this.question();
    const value: AnswerValue = this.store.value(assignmentId, question.id);
    return isAnswered(question, value) ||
      this.store.needs(assignmentId, question.id)
      ? ''
      : REVIEW_SESSION.nothingChosen;
  }
}
