// A heading: the title of its page, the head of a part of it, or a small label. The
// first title of a page is the page's own: it names the page's section and takes the
// focus after a jump. A title's words rise one by one where its entrance asks.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type { HeadingView } from '@orbit360/contract';
import { NeueWordsComponent } from '../kit/neue-words.component';
import { blockIn } from './block-motion';

/** The longest word a title at its largest holds on a line, and the most words. */
const WORD_MOST = 8;
const WORDS_MOST = 2;
/** The longest word and the longest text one size down holds; anything longer is set two sizes down. */
const LONG_WORD_MOST = 12;
const LONG_MOST = 26;

/** How far down the largest title is set so that a long text stands in a few lines: it wraps, and is never cut. */
export function lengthOf(text: string): 'long' | 'longer' | null {
  const words = text.trim().split(/\s+/);
  const longest = Math.max(...words.map((word) => word.length));
  if (words.length <= WORDS_MOST && longest <= WORD_MOST) {
    return null;
  }
  return longest <= LONG_WORD_MOST && text.trim().length <= LONG_MOST
    ? 'long'
    : 'longer';
}

@Component({
  selector: 'app-dv-heading',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueWordsComponent],
  host: { class: 'dv-heading' },
  template: `
    @let shown = view();
    @let m = motion();
    @if (shown.level === 'TITLE') {
      @if (titleId(); as id) {
        <h2
          [class]="titleClass()"
          [id]="id"
          tabindex="-1"
          [attr.data-in]="titleIn()"
          [attr.data-carry]="shown.carry"
          [attr.data-fit]="shown.carry ? 'font' : null"
          [attr.data-len]="len()"
        >
          <app-neue-words [text]="shown.text" />
        </h2>
      } @else {
        <h3
          [class]="titleClass()"
          [attr.data-in]="titleIn()"
          [attr.data-carry]="shown.carry"
          [attr.data-fit]="shown.carry ? 'font' : null"
          [attr.data-len]="len()"
        >
          <app-neue-words [text]="shown.text" />
        </h3>
      }
    } @else if (shown.level === 'SECTION') {
      <h3
        class="dv-h"
        [attr.data-size]="shown.size"
        [attr.data-in]="m.part"
        [attr.data-carry]="shown.carry"
      >
        {{ shown.text }}
      </h3>
    } @else {
      <p
        class="dv-label"
        [attr.data-size]="shown.size"
        [attr.data-in]="m.part"
        [attr.data-carry]="shown.carry"
      >
        {{ shown.text }}
      </p>
    }
  `,
})
export class HeadingBlockComponent {
  readonly view = input.required<HeadingView>();
  /** The id the page's own title takes; `null` for every other heading. */
  readonly titleId = input<string | null>(null);

  protected readonly motion = computed(() => blockIn(this.view()));

  protected readonly titleIn = computed(() => {
    const { entrance, part } = this.motion();
    return entrance === 'WORDS' ? 'words' : part;
  });

  protected readonly titleClass = computed(() => {
    const { size } = this.view();
    return `nv-title${size === 'XL' ? ' nv-title--xl' : size === 'M' ? ' nv-title--m' : ''}`;
  });

  /** Only the largest title is set down for a long text. */
  protected readonly len = computed(() =>
    this.view().size === 'XL' ? lengthOf(this.view().text) : null,
  );
}
