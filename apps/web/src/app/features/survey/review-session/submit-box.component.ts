import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { UnavailableDirective, uniqueName } from '../../../shared/ui';
import { isComplete } from '../form/progress';
import { SubmitBoxComponent } from '../form/submit-box.component';
import { FORM } from '../words';
import { ReviewSessionStore } from './review-session.store';
import { REVIEW_SESSION, countInWords, submitOneFor } from './words';

/**
 * Submitting a review session. "Submit feedback" is the single-reviewee form's
 * control, counting over every reviewee not yet submitted: unavailable, in its place,
 * until each of them is complete, and then showing the list by reviewee when pressed. Beneath it "Submit for one reviewee" opens a row for each reviewee not
 * yet submitted, whose own button is unavailable until that reviewee is complete.
 */
@Component({
  selector: 'app-review-submit-box',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SubmitBoxComponent, UnavailableDirective],
  styleUrl: './submit-box.component.scss',
  template: `
    <app-submit-box
      [progress]="store.toGo()"
      [problem]="problem()"
      (pressed)="store.pressSubmitAll()"
    />
    <button
      type="button"
      class="link one-toggle"
      [attr.aria-expanded]="open()"
      [attr.aria-controls]="listId"
      (click)="open.set(!open())"
    >
      {{ words.submitOne }}
    </button>
    <ul class="one-list" [id]="listId" [hidden]="!open()">
      @for (row of rows(); track row.assignmentId) {
        <li>
          <b>{{ row.name }}</b>
          <span class="one-count">{{ row.count }}</span>
          <button
            type="button"
            class="btn send sm"
            [appUnavailable]="!row.complete"
            [attr.aria-label]="row.action"
            (unavailablePress)="store.pressSubmitOne(row.assignmentId)"
            (click)="store.pressSubmitOne(row.assignmentId)"
          >
            {{ words.submitOneButton }}
          </button>
        </li>
      }
    </ul>
  `,
})
export class ReviewSubmitBoxComponent {
  protected readonly store = inject(ReviewSessionStore);
  protected readonly words = REVIEW_SESSION;
  protected readonly listId = uniqueName('submit-one');
  protected readonly open = signal(false);

  /** One row for each reviewee who can still be submitted. */
  protected readonly rows = computed(() =>
    this.store
      .reviewees()
      .filter((reviewee) => reviewee.condition === 'EDITABLE')
      .map(({ assignmentId, name }) => {
        const count = this.store.count(assignmentId);
        return {
          assignmentId,
          name,
          count: countInWords(count.answered, count.required),
          complete: isComplete(count),
          action: submitOneFor(name),
        };
      }),
  );

  protected readonly problem = computed(() =>
    this.store.submitProblem()?.kind === 'NOT_SAVED'
      ? `${FORM.notSavedSoNotSubmitted} ${FORM.notSavedSoNotSubmittedNext}`
      : '',
  );
}
