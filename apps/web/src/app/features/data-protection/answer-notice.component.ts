import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import type { CycleNotice } from '@orbit360/contract';
import { assistMessages } from '@orbit360/engine';
import { DialogComponent } from '../../shared/ui';
import { DataProtectionApi } from './data-protection.api';

/**
 * The notice of a cycle, drawn over the page: what the feedback is for, who
 * reads it, how long it is kept and whom to ask. Continue records that it
 * was seen, once a cycle; the server saves no answer before. The way back
 * records nothing, and the page that drew the notice decides where it leads.
 * A notice that cannot be read is not shown, and the server's own refusal
 * then says so.
 */
@Component({
  selector: 'app-answer-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent],
  template: `
    @if (sentences(); as sentences) {
      <app-dialog
        heading="Notice"
        confirmLabel="Continue"
        icon="shield"
        [open]="true"
        [backLabel]="backLabel()"
        [busy]="busy()"
        (openChange)="$event || leave()"
        (confirmed)="seen()"
      >
        <div class="notice" data-testid="answer-notice">
          @for (sentence of sentences; track sentence) {
            <p>{{ sentence }}</p>
          }
        </div>
      </app-dialog>
    }
  `,
  styles: `
    .notice {
      display: grid;
      gap: var(--space-3);
    }
    p {
      margin: 0;
    }
  `,
})
export class AnswerNoticeComponent {
  readonly cycleId = input.required<string>();
  /** The way out without acknowledging: nothing is recorded, and the notice is shown again next time. */
  readonly backLabel = input('Back');
  /** The person left by the way out. */
  readonly left = output<void>();
  /** The person acknowledged the notice. */
  readonly acknowledged = output<void>();

  private readonly api = inject(DataProtectionApi);
  private readonly notice = signal<CycleNotice | null>(null);
  protected readonly busy = signal(false);
  /** Left by the way out: not shown again until the page is opened again. */
  private readonly gone = signal(false);

  protected readonly sentences = computed(() => {
    const notice = this.notice();
    // A cycle started before purposes were kept has none: its notice is
    // drawn all the same, without that sentence, or nobody in it could ever
    // acknowledge it and the server would refuse every answer.
    if (!notice || notice.seenAt !== null || this.gone()) {
      return null;
    }
    return assistMessages.noticeSentences({
      organisation: notice.organisation,
      groups: notice.groups,
      purpose: notice.purpose,
      months: notice.retentionMonths,
      officer: notice.officer?.name ?? null,
      officerContact: notice.officer?.email ?? null,
      // Where readers of this cycle's reports may use the AI coach, a
      // reviewer is told who runs the model before the first answer is kept.
      coach: notice.asReviewer ? (notice.coach ?? null) : null,
    });
  });

  constructor() {
    effect(() => {
      const cycleId = this.cycleId();
      untracked(() => {
        this.notice.set(null);
        this.gone.set(false);
        this.api.notice(cycleId).subscribe({
          next: (notice) => this.notice.set(notice),
          error: () => this.notice.set(null),
        });
      });
    });
  }

  protected leave(): void {
    if (this.sentences() === null) {
      return;
    }
    this.gone.set(true);
    this.left.emit();
  }

  protected seen(): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.api.noticeSeen(this.cycleId()).subscribe({
      next: ({ seenAt }) => {
        this.busy.set(false);
        this.notice.update((notice) => notice && { ...notice, seenAt });
        this.acknowledged.emit();
      },
      error: () => this.busy.set(false),
    });
  }
}
