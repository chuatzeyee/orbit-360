import {
  ChangeDetectionStrategy,
  Component,
  input,
  model,
  output,
} from '@angular/core';
import type { CycleCompletionSummary, CycleDetail } from '@orbit360/contract';
import { DialogComponent } from '../../../../shared/ui';
import type { Notice } from '../cycle-messages';
import { NoticeComponent } from '../cycle-states.component';
import { CLOSE } from '../cycle-words';

/**
 * The confirmation of a closing: how many assignments are unfinished and
 * will not be counted, how many reviewees would have a group left out, and that closing
 * cannot be undone. Its numbers are read from the route when it opens, never from the
 * page's memory. The sentence about groups says "would", because a report applies a
 * stricter test than this count.
 */
@Component({
  selector: 'app-close-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, NoticeComponent],
  template: `
    <app-dialog
      [(open)]="open"
      [heading]="words.question(cycle().name)"
      [confirmLabel]="words.action"
      [backLabel]="words.back"
      [busy]="busy()"
      (confirmed)="confirmed.emit()"
    >
      @if (completion(); as completion) {
        @if (
          completion.overall.submittedCount === 0 &&
          completion.overall.totalCount > 0
        ) {
          <p>{{ words.nothingSubmitted }}</p>
        }
        <p>{{ words.unfinished(completion.overall.outstandingCount) }}</p>
        @if (completion.rateesBelowMinimumCount > 0) {
          <p>{{ words.belowMinimum(completion.rateesBelowMinimumCount) }}</p>
        }
        <p>{{ words.final }}</p>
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
export class CloseDialogComponent {
  readonly open = model(false);
  readonly cycle = input.required<CycleDetail>();
  /** The figures as they stood when the dialog was opened. */
  readonly completion = input.required<CycleCompletionSummary | null>();
  readonly busy = input(false);
  /** A refusal that leaves the dialog standing. */
  readonly notice = input<Notice | null>(null);
  readonly confirmed = output<void>();

  protected readonly words = CLOSE;
}
