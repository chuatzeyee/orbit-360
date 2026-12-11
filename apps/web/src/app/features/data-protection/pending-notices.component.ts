import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { PendingNotices } from '@orbit360/contract';
import { AnswerNoticeComponent } from './answer-notice.component';
import { DataProtectionApi } from './data-protection.api';

/**
 * The notices a person has yet to see as a reviewee, put to them when they
 * next open Orbit: feedback about them is collected from the day a cycle
 * starts, whether or not they review anybody, so they are told then and not
 * only when results are released. One at a time. Later puts the rest off
 * until Orbit is opened again and records nothing.
 *
 * A reviewer who is no reviewee of the cycle meets its notice on the form,
 * before anything of theirs is kept.
 */
@Component({
  selector: 'app-pending-notices',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AnswerNoticeComponent],
  template: `
    @if (next(); as cycleId) {
      <app-answer-notice
        [cycleId]="cycleId"
        backLabel="Later"
        (acknowledged)="done(cycleId)"
        (left)="waiting.set([])"
      />
    }
  `,
})
export class PendingNoticesComponent {
  protected readonly waiting = signal<readonly string[]>([]);
  protected readonly next = computed(() => this.waiting()[0] ?? null);

  constructor() {
    inject(DataProtectionApi)
      .pendingNotices()
      .subscribe({
        next: ({ items }: PendingNotices) =>
          this.waiting.set(
            items
              .filter(({ asReviewee }) => asReviewee)
              .map(({ cycleId }) => cycleId),
          ),
        // A list that cannot be read shows nothing here: the form and the report still hold their own notice.
        error: () => this.waiting.set([]),
      });
  }

  protected done(cycleId: string): void {
    this.waiting.update((ids) => ids.filter((id) => id !== cycleId));
  }
}
