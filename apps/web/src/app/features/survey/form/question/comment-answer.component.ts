import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  signal,
} from '@angular/core';
import { MAX_COMMENT_LENGTH } from '@orbit360/contract';
import { FIELD, type Who } from '../../../../shared/ui';
import { NO_ANSWER, type AnswerValue, comment } from '../answers';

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
        ></textarea>
      </app-field>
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
  }
}
