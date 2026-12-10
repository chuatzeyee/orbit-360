import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import type { AssignmentId, TextQuestion } from '@orbit360/contract';
import {
  TabPanelComponent,
  TabsComponent,
  countWords,
  wordCountText,
} from '../../../shared/ui';
import { CommentAnswerComponent } from '../form/question/comment-answer.component';
import { whoSeesAComment } from '../stand-ins/words';
import { FORM } from '../words';
import { type Reviewee, fieldIdOf } from './review-session.state';
import { ReviewSessionStore } from './review-session.store';
import { REVIEW_SESSION } from './words';

/**
 * A text question on the form for several reviewees: one
 * tab for each reviewee, named in full with whether anything is written, and one
 * comment box at a time, at the reading measure and not inside a column. The text of
 * every reviewee lives in the store, so choosing another tab loses nothing. Beside
 * the box the form says who will see that reviewee's comment.
 */
@Component({
  selector: 'app-comment-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommentAnswerComponent, TabPanelComponent, TabsComponent],
  styleUrl: './comment-tabs.component.scss',
  template: `
    @let asked = question();
    <app-tabs
      [label]="asked.text"
      [selected]="store.commentFor(asked.id)"
      (selectedChange)="choose($event)"
    >
      @for (reviewee of store.reviewees(); track reviewee.assignmentId) {
        @let id = reviewee.assignmentId;
        <app-tab-panel [key]="id" [label]="reviewee.name" [note]="note(id)">
          @if (reviewee.condition !== 'EDITABLE' && !written(id)) {
            <p class="muted">
              {{
                reviewee.condition === 'SUBMITTED'
                  ? 'No answer was given.'
                  : words.notCounted
              }}
            </p>
          } @else {
            <div [id]="fieldId(id)">
              <app-comment-answer
                [label]="asked.text"
                [person]="reviewee.name"
                [who]="reviewee.position"
                [value]="store.value(id, asked.id)"
                (valueChange)="store.answer(id, asked.id, $event)"
                [error]="store.needs(id, asked.id) ? form.answerNeeded : ''"
                [readonly]="!store.canAnswer(id)"
                [whoSees]="whoSees(reviewee)"
              />
            </div>
          }
        </app-tab-panel>
      }
    </app-tabs>
  `,
})
export class CommentTabsComponent {
  readonly question = input.required<TextQuestion>();

  protected readonly store = inject(ReviewSessionStore);
  protected readonly words = REVIEW_SESSION;
  protected readonly form = FORM;

  protected fieldId(assignmentId: AssignmentId): string {
    return fieldIdOf(assignmentId, this.question().id);
  }

  private text(assignmentId: AssignmentId): string {
    return this.store.value(assignmentId, this.question().id).textValue ?? '';
  }

  protected written(assignmentId: AssignmentId): boolean {
    return countWords(this.text(assignmentId)) > 0;
  }

  /** Under the name on a tab: "64 words", or "Nothing yet". */
  protected note(assignmentId: AssignmentId): string {
    return this.written(assignmentId)
      ? wordCountText(this.text(assignmentId))
      : 'Nothing yet';
  }

  protected whoSees(reviewee: Reviewee): string {
    return whoSeesAComment(
      reviewee.raterGroupType,
      reviewee.anonymity,
      reviewee.name,
    );
  }

  /** The tabs name a panel by its key, which is the member's assignment. */
  protected choose(key: string | undefined): void {
    const reviewee = this.store.reviewees().find((r) => r.assignmentId === key);
    if (reviewee) {
      this.store.showComment(this.question().id, reviewee.assignmentId);
    }
  }
}
