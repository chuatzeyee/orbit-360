// One comment, word for word. It is drawn as plain text by interpolation, so nothing a
// person wrote is ever read as markup, and its line breaks are kept by the sheet.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  input,
} from '@angular/core';

@Component({
  selector: 'app-neue-quote',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'nv-quote' },
  template: `<blockquote class="nv-quote__q">
    <p>{{ text() }}</p>
  </blockquote>`,
})
export class NeueQuoteComponent {
  readonly text = input.required<string>();
}
