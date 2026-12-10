import {
  ChangeDetectionStrategy,
  Component,
  input,
  model,
  output,
} from '@angular/core';
import type { CycleDetail, CycleReadiness } from '@orbit360/contract';
import { DialogComponent } from '../../../../shared/ui';
import type { Notice } from '../cycle-messages';
import { NoticeComponent } from '../cycle-states.component';
import { ACTIVATE, READINESS } from '../cycle-words';

/**
 * The confirmation of an activation: how many reviewers and reviewees are
 * involved, what can no longer be changed afterwards, and that Orbit 360 sends no
 * e-mail; before the start date, the planned date and that the cycle opens today; and
 * how many groups that can never be shown were confirmed. Its numbers are those of the
 * readiness check. "Activate cycle" is the send button: it opens the cycle to every
 * reviewer and cannot be taken back.
 */
@Component({
  selector: 'app-activate-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, NoticeComponent],
  template: `
    <app-dialog
      [(open)]="open"
      [heading]="words.question(cycle().name)"
      [confirmLabel]="words.action"
      [backLabel]="words.back"
      kind="send"
      [busy]="busy()"
      (confirmed)="confirmed.emit()"
    >
      @if (readiness(); as readiness) {
        <p>
          {{
            words.people(
              readiness.raterCount,
              readiness.rateeCount,
              readiness.assignmentCount
            )
          }}
        </p>
        @if (readiness.warnings.isBeforeStartDate) {
          <p>{{ readinessWords.beforeStart(cycle().startDate) }}</p>
        }
        <p>{{ words.locked }}</p>
        @if (confirmedCount() > 0) {
          <p>{{ words.confirmed(confirmedCount()) }}</p>
        }
      }
      <app-cycle-notice class="notice" [notice]="notice()" />
    </app-dialog>
  `,
  styles: `
    p + p,
    .notice {
      margin-top: var(--space-3);
    }
  `,
})
export class ActivateDialogComponent {
  readonly open = model(false);
  readonly cycle = input.required<CycleDetail>();
  /** The check the administrator was shown, whose numbers the dialog states. */
  readonly readiness = input.required<CycleReadiness | null>();
  /** How many groups that can never be shown were ticked. */
  readonly confirmedCount = input(0);
  readonly busy = input(false);
  /** A refusal that leaves the dialog standing. */
  readonly notice = input<Notice | null>(null);
  readonly confirmed = output<void>();

  protected readonly words = ACTIVATE;
  protected readonly readinessWords = READINESS;
}
