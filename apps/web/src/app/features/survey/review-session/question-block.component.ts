import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import type { SurveyImageForRater, SurveyQuestion } from '@orbit360/contract';
import { QuestionFrameComponent } from '../form/question/question-frame.component';
import { AnswerGridComponent } from './answer-grid.component';
import { CommentTabsComponent } from './comment-tabs.component';
import { questionState } from './review-session.state';
import { ReviewSessionStore } from './review-session.store';

/**
 * One question of the form for several reviewees: the single-reviewee form's frame
 * (number, statement, whether an answer is required, what the ends of a scale mean),
 * with who still lacks an answer, and beneath it one answer for each
 * reviewee, or the comment tabs for a text question. The question is shown once, in
 * the wording for a rater who is not the reviewee.
 */
@Component({
  selector: 'app-question-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AnswerGridComponent, CommentTabsComponent, QuestionFrameComponent],
  template: `
    @let asked = question();
    <app-question-frame
      #frame
      [question]="asked"
      [number]="store.numberOf(asked.id)"
      [state]="state()"
      [images]="images()"
    >
      @if (asked.type === 'TEXT') {
        <app-comment-tabs [question]="asked" />
      } @else {
        <app-answer-grid [question]="asked" [describedBy]="frame.metaId()" />
      }
    </app-question-frame>
  `,
})
export class QuestionBlockComponent {
  readonly question = input.required<SurveyQuestion>();
  /** The question's pictures, shown under its wording. */
  readonly images = input<readonly SurveyImageForRater[]>([]);

  protected readonly store = inject(ReviewSessionStore);

  protected readonly state = computed(
    () => questionState(this.question(), this.store.reviewees()).words,
  );
}
