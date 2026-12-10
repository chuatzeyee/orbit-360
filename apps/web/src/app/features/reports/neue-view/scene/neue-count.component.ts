// A figure that counts up as its scene arrives. A reader hears the server's text once;
// the engine counts in the copy that is hidden from a reader, and only where the text
// is a plain number: a stand-in ("Not shown") is drawn as it is and never counts.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';

const PLAIN_NUMBER = /^\d+(\.\d+)?$/;

@Component({
  selector: 'app-neue-count',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `<span class="vh">{{ text() }}</span
    ><span aria-hidden="true" [attr.data-count]="counted()">{{
      text()
    }}</span>`,
})
export class NeueCountComponent {
  readonly text = input.required<string>();

  /** What the engine counts up to; null where the text is no plain number. */
  protected readonly counted = computed(() =>
    PLAIN_NUMBER.test(this.text()) ? this.text() : null,
  );
}
