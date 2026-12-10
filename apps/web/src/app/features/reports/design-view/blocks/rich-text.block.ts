// Formatted text. Each part is drawn by the product's own drawing of formatted text,
// part by part and never as markup; a list is drawn here, an item a line that comes on
// after the one before it. Every field was replaced by its text when the design was
// resolved, so nothing here knows a field from a word.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type {
  RichTextBlock,
  RichTextDocument,
  RichTextView,
} from '@orbit360/contract';
import { RichTextComponent } from '../../../../shared/ui/rich-text/rich-text.component';
import { blockIn, stepOf } from './block-motion';

type Part =
  | { readonly kind: 'text'; readonly doc: RichTextDocument }
  | {
      readonly kind: 'ol' | 'ul';
      readonly items: readonly RichTextDocument[];
    };

const docOf = (content: readonly RichTextBlock[]): RichTextDocument => ({
  type: 'doc',
  content,
});

function partsOf(doc: RichTextDocument): readonly Part[] {
  return doc.content.map((block): Part => {
    if (block.type === 'orderedList' || block.type === 'bulletList') {
      return {
        kind: block.type === 'orderedList' ? 'ol' : 'ul',
        items: block.content.map((item) => docOf(item.content)),
      };
    }
    return { kind: 'text', doc: docOf([block]) };
  });
}

@Component({
  selector: 'app-dv-rich-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [RichTextComponent],
  host: { class: 'dv-rich' },
  template: `
    @let m = motion();
    @for (part of parts(); track $index; let at = $index) {
      @switch (part.kind) {
        @case ('text') {
          <app-rich-text
            [document]="part.doc"
            [attr.data-in]="m.part"
            [attr.data-o]="step(at)"
          />
        }
        @case ('ol') {
          <ol class="dv-rich__steps">
            @for (item of part.items; track $index; let n = $index) {
              <li [attr.data-in]="m.part" [attr.data-o]="step(at + n)">
                <span class="dv-rich__no nv-num" aria-hidden="true">{{
                  n + 1
                }}</span>
                <app-rich-text [document]="item" />
              </li>
            }
          </ol>
        }
        @case ('ul') {
          <ul class="dv-rich__list">
            @for (item of part.items; track $index; let n = $index) {
              <li [attr.data-in]="m.part" [attr.data-o]="step(at + n)">
                <app-rich-text [document]="item" />
              </li>
            }
          </ul>
        }
      }
    }
  `,
})
export class RichTextBlockComponent {
  readonly view = input.required<RichTextView>();

  protected readonly motion = computed(() => blockIn(this.view()));
  protected readonly parts = computed(() => partsOf(this.view().doc));

  protected step(at: number): number {
    return stepOf(this.motion().o, at);
  }
}
