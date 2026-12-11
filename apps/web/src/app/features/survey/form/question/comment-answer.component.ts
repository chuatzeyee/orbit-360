import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { MAX_COMMENT_LENGTH } from '@orbit360/contract';
import { assistCommentCheck } from '@orbit360/engine';
import { FIELD, type Who } from '../../../../shared/ui';
import { CommentCheckContext } from './comment-check-context';
import { NO_ANSWER, type AnswerValue, comment } from '../answers';

/** How long after the last key the comment is checked. */
export const COMMENT_CHECK_WAIT_MS = 600;

const LIMIT_IN_WORDS = MAX_COMMENT_LENGTH.toLocaleString('en-GB');

/**
 * The first `MAX_COMMENT_LENGTH` of a text, counted as the browser's own control and
 * the server count it, in UTF-16 code units. A
 * character that takes two units is kept whole or not at all.
 */
function heldTo(text: string): string {
  const kept = text.slice(0, MAX_COMMENT_LENGTH);
  const last = kept.charCodeAt(kept.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? kept.slice(0, -1) : kept;
}

/**
 * The answer to a text question, for one ratee: a comment box that grows with what
 * is written, in any script, shown again exactly as entered and never as markup. It holds no more than the limit and says so, counts the
 * words, and says beside it who will see the comment.
 */
@Component({
  selector: 'app-comment-answer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD],
  styleUrl: './comment-answer.component.scss',
  host: { '[attr.data-who]': 'who() ?? null' },
  template: `
    <div class="comment">
      <div class="box">
      <app-field
        [label]="visibleLabel()"
        [error]="error()"
        [hint]="hint()"
        [wordCountOf]="text()"
      >
        <textarea
          appFieldControl
          rows="4"
          [attr.maxlength]="max"
          [attr.aria-label]="name()"
          [value]="text()"
          [readOnly]="readonly()"
          (paste)="pasted($event)"
          (input)="typed($event)"
          (blur)="settle()"
        ></textarea>
      </app-field>
      <!-- Advice worked out on the device: it never blocks and never quotes. -->
      <ul class="notes" aria-live="polite" data-testid="comment-notes">
        @for (note of notes(); track note.code) {
          <li>{{ note.label }}</li>
        }
      </ul>
      </div>
      @if (whoSees()) {
        <div class="who-sees">
          <p class="who-sees-title">Who will see this</p>
          <p class="small">{{ whoSees() }}</p>
        </div>
      }
    </div>
  `,
})
export class CommentAnswerComponent {
  /** The question's wording, which the box's accessible name holds. */
  readonly label = input.required<string>();
  readonly value = model<AnswerValue>(NO_ANSWER);
  /** What is wrong with the answer, in a sentence; '' when nothing is. */
  readonly error = input('');
  readonly readonly = input(false);
  /** Who will see the comment, in the sentence for the rater group; '' where no assignment is behind the question. */
  readonly whoSees = input('');
  /** A ratee's full name, which the label above the box then gives. */
  readonly person = input('');
  /** The ratee's colour. */
  readonly who = input<Who>();

  protected readonly max = MAX_COMMENT_LENGTH;
  private readonly cut = signal(false);
  private pasteWasCut = false;

  private readonly check = inject(CommentCheckContext);
  private readonly facts = this.check.held;
  /** The text as it stood when the writer last paused or left the box. */
  private readonly settled = signal<string | null>(null);
  private waiting: ReturnType<typeof setTimeout> | undefined;

  /** At most two label lines about the wording; none while the writer types, on a read-only form, or where no form set the facts. */
  protected readonly notes = computed(() => {
    const facts = this.facts();
    const text = this.settled();
    if (!facts || text === null || this.readonly()) {
      return [];
    }
    const about = this.person() || facts.revieweeNames[0] || '';
    return assistCommentCheck.checkComment(text, {
      reviewerName: this.check.reviewerName(),
      revieweeName: about,
      otherNames: facts.revieweeNames.filter((name) => name !== about),
      anonymous: facts.anonymous,
      questionnaireWords: facts.questionnaireWords,
    });
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.waiting));
  }

  protected settle(): void {
    clearTimeout(this.waiting);
    this.settled.set(this.text());
  }

  protected readonly text = computed(() => this.value().textValue ?? '');
  protected readonly visibleLabel = computed(() =>
    this.person() ? `Your comment about ${this.person()}` : 'Your comment',
  );
  protected readonly name = computed(
    () => `${this.visibleLabel()}: ${this.label()}`,
  );

  /** The limit is said when it is reached, and a paste that was cut short is never lost without a word. */
  protected readonly hint = computed(() => {
    if (this.cut()) {
      return `Only the first ${LIMIT_IN_WORDS} characters were kept.`;
    }
    return this.text().length >= MAX_COMMENT_LENGTH
      ? `Limit of ${LIMIT_IN_WORDS} characters reached.`
      : '';
  });

  /** A paste comes before the change it makes: this works out whether the box will have to cut it. */
  protected pasted(event: ClipboardEvent): void {
    const box = event.target as HTMLTextAreaElement;
    const pasted = (event.clipboardData?.getData('text') ?? '').replace(
      /\r\n/g,
      '\n',
    );
    const replaced = box.selectionEnd - box.selectionStart;
    this.pasteWasCut =
      box.value.length - replaced + pasted.length > MAX_COMMENT_LENGTH;
  }

  protected typed(event: Event): void {
    const box = event.target as HTMLTextAreaElement;
    const tooLong = box.value.length > MAX_COMMENT_LENGTH;
    if (tooLong) {
      box.value = heldTo(box.value);
    }
    this.cut.set(tooLong || this.pasteWasCut);
    this.pasteWasCut = false;
    this.value.set(comment(box.value));
    clearTimeout(this.waiting);
    // A note is about the words as they stood: once they change it is taken
    // away, and the check runs again at the next pause.
    this.settled.set(null);
    this.waiting = setTimeout(() => this.settle(), COMMENT_CHECK_WAIT_MS);
  }
}
