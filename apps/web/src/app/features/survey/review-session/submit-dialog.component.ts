import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { ApiFailure } from '../../../core/api/api-failure';
import { DialogComponent } from '../../../shared/ui';
import { AlertComponent } from '../stand-ins/alert.component';
import {
  FORM,
  canStillAnswer,
  optionalNoAnswer,
  tryAgainOrQuote,
} from '../words';
import { ReviewSessionStore } from './review-session.store';
import { REVIEW_SESSION, shownAs, submitFor } from './words';

/**
 * The dialog that confirms a submission through a review session: the dialog, asked as a question that names who is being submitted;
 * that submitted feedback cannot be changed; the reviewees to be submitted, in groups
 * by how their feedback will be shown; and who will not be submitted now. Its button
 * carries the name of the control that opened it, and the way back says what it does.
 */
@Component({
  selector: 'app-review-submit-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AlertComponent, DialogComponent],
  template: `
    <app-dialog
      [(open)]="store.confirming"
      [heading]="heading()"
      [confirmLabel]="form.submit"
      [backLabel]="form.keepEditing"
      kind="send"
      [busy]="store.submitting()"
      (confirmed)="store.confirmSubmit()"
    >
      @if (failed(); as next) {
        <app-survey-alert [heading]="words.nothingSubmitted" [detail]="next" />
      }
      <p>{{ words.onceSubmitted }}</p>
      <dl>
        @for (group of groups(); track group.how) {
          <div>
            <dt>{{ group.how }}</dt>
            <dd>{{ group.names }}</dd>
          </div>
        }
        @if (waiting()) {
          <div>
            <dt>{{ words.notSubmittedNow }}</dt>
            <dd>{{ waiting() }}</dd>
          </div>
        }
      </dl>
      @if (store.optionalLeft() > 0) {
        <p class="optional-left">
          {{ optionalSentence() }}
          <button type="button" class="link" (click)="store.showUnanswered()">
            {{ form.showUnanswered }}
          </button>
        </p>
      }
    </app-dialog>
  `,
})
export class ReviewSubmitDialogComponent {
  protected readonly store = inject(ReviewSessionStore);
  protected readonly words = REVIEW_SESSION;
  protected readonly form = FORM;

  protected readonly heading = computed(() =>
    submitFor(this.store.asking().submitting.map((r) => r.name)),
  );

  /** The reviewees to be submitted, under how each one's feedback will be shown. */
  protected readonly groups = computed(() => {
    const groups = new Map<string, string[]>();
    for (const reviewee of this.store.asking().submitting) {
      const how = shownAs(reviewee.raterGroupType, reviewee.anonymity);
      groups.set(how, [...(groups.get(how) ?? []), reviewee.name]);
    }
    return [...groups].map(([how, names]) => ({
      how,
      names: names.join(', '),
    }));
  });

  protected readonly waiting = computed(() =>
    this.store
      .asking()
      .waiting.map((r) => r.name)
      .join(', '),
  );

  /** How many optional questions have no answer, and that they can still be answered. */
  protected readonly optionalSentence = computed(() => {
    const count = this.store.optionalLeft();
    return `${optionalNoAnswer(count)} ${canStillAnswer(count)}`;
  });

  /** What to do about a submission that failed for a reason that may pass; '' when none has. */
  protected readonly failed = computed(() => {
    const problem = this.store.submitProblem();
    if (problem?.kind !== 'NOT_SUBMITTED') {
      return '';
    }
    return tryAgainOrQuote(
      problem.failure instanceof ApiFailure ? problem.failure.requestId : null,
    );
  });
}
