import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
} from '@angular/core';
import { DialogComponent } from '../../../shared/ui';
import { AlertComponent } from '../stand-ins/alert.component';
import { FORM, canStillAnswer, optionalNoAnswer } from '../words';

/**
 * The dialog that confirms a submission: the dialog, asked
 * as a question that names whom the feedback is for, saying how it will be shown and
 * that it is final. Its confirming button has the name of the control that opened it,
 * and the way back is named for what it does.
 */
@Component({
  selector: 'app-submit-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AlertComponent, DialogComponent],
  template: `
    <app-dialog
      [(open)]="open"
      [heading]="heading()"
      [confirmLabel]="words.submit"
      [backLabel]="words.keepEditing"
      kind="send"
      [busy]="busy()"
      (confirmed)="confirmed.emit()"
    >
      @if (failed()) {
        <app-survey-alert
          [heading]="words.notSubmitted"
          [detail]="words.notSubmittedNext"
        />
      }
      <p>{{ words.onceSubmitted }}</p>
      <p>{{ how() }}</p>
      @if (optionalLeft() > 0) {
        <p class="optional-left">
          {{ optionalSentence() }}
          <button type="button" class="link" (click)="showUnanswered.emit()">
            {{ words.showUnanswered }}
          </button>
        </p>
      }
    </app-dialog>
  `,
})
export class SubmitDialogComponent {
  readonly open = model(false);
  /** The question being asked: "Submit feedback for Tansy Wynn Lowe?" */
  readonly heading = input.required<string>();
  /** How this feedback will be shown, in the sentence for the rater group. */
  readonly how = input.required<string>();
  /** The confirmed submission is awaiting its answer. */
  readonly busy = input(false);
  /** The submission failed for a reason that may pass: the dialog stays, and says so. */
  readonly failed = input(false);
  /** How many optional questions have no answer. */
  readonly optionalLeft = input(0);
  readonly confirmed = output<void>();
  /** The rater asked to see the questions without an answer before submitting. */
  readonly showUnanswered = output<void>();

  protected readonly words = FORM;
  protected readonly optionalSentence = computed(() => {
    const count = this.optionalLeft();
    return `${optionalNoAnswer(count)} ${canStillAnswer(count)}`;
  });
}
