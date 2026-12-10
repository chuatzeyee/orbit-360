import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
} from '@angular/core';
import type { SurveyImageForRater, SurveyQuestion } from '@orbit360/contract';
import { NO_ANSWER, type AnswerValue, sameValue } from '../answers';
import { ChoiceAnswerComponent } from './choice-answer.component';
import { CommentAnswerComponent } from './comment-answer.component';
import { QuestionFrameComponent, wordingOf } from './question-frame.component';
import { RatingAnswerComponent } from './rating-answer.component';

/**
 * One question as the form for one ratee draws it: the frame with one answer. It is
 * the one presentation of a question: the read-only view is this
 * component with `readonly` set, and there is no second renderer.
 */
@Component({
  selector: 'app-question',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ChoiceAnswerComponent,
    CommentAnswerComponent,
    QuestionFrameComponent,
    RatingAnswerComponent,
  ],
  template: `
    <app-question-frame
      #frame
      [question]="question()"
      [number]="number()"
      [self]="self()"
      [images]="images()"
    >
      @let asked = question();
      @if (readonly() && unanswered()) {
        <p class="muted">No answer was given.</p>
      } @else {
        @switch (asked.type) {
          @case ('RATING') {
            <app-rating-answer
              [question]="asked"
              [label]="wording()"
              [(value)]="value"
              [error]="error()"
              [readonly]="readonly()"
            />
          }
          @case ('MCQ') {
            <app-choice-answer
              [question]="asked"
              [label]="wording()"
              [(value)]="value"
              [error]="error()"
              [readonly]="readonly()"
              [describedBy]="frame.metaId()"
            />
          }
          @case ('TEXT') {
            <app-comment-answer
              [label]="wording()"
              [(value)]="value"
              [error]="error()"
              [readonly]="readonly()"
              [whoSees]="whoSees()"
            />
          }
        }
      }
    </app-question-frame>
  `,
})
export class QuestionComponent {
  readonly question = input.required<SurveyQuestion>();
  /** The question's place in the whole form, counted from 1. */
  readonly number = input.required<number>();
  readonly value = model<AnswerValue>(NO_ANSWER);
  /** The form is the rater's self-assessment. */
  readonly self = input(false);
  /** Who will see a comment, in the sentence for the assignment's rater group. */
  readonly whoSees = input('');
  /** What is wrong with the answer, in a sentence; '' when nothing is. */
  readonly error = input('');
  /** Submitted, or closed: the answer is shown and nothing can be changed. */
  readonly readonly = input(false);
  /** The question's pictures, shown under its wording. */
  readonly images = input<readonly SurveyImageForRater[]>([]);

  protected readonly wording = computed(() =>
    wordingOf(this.question(), this.self()),
  );
  protected readonly unanswered = computed(() =>
    sameValue(this.value(), NO_ANSWER),
  );
}
