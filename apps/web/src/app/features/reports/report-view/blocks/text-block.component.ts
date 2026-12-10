import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { TextBlockView } from '@orbit360/contract';
import { uniqueName } from '../../../../shared/ui';

/**
 * The `TEXT` block: the template's own plain text, exactly as
 * written. It is bound as text, so markup is shown as characters and never read as
 * markup; its line breaks are kept. With a title it is a region named by it.
 */
@Component({
  selector: 'app-text-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'card',
    '[attr.role]': 'block().title ? "region" : null',
    '[attr.aria-labelledby]': 'block().title ? id : null',
  },
  template: `
    @if (block().title; as title) {
      <div class="card-h">
        <h2 class="item" [id]="id">{{ title }}</h2>
      </div>
    }
    <div class="card-b">
      <p class="text">{{ block().text }}</p>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .text {
      max-width: 72ch;
      white-space: pre-line;
      overflow-wrap: anywhere;
      color: var(--ink-2);
    }
  `,
})
export class TextBlockComponent {
  readonly block = input.required<TextBlockView>();

  protected readonly id = uniqueName('text-block');
}
