// A title's words, each wrapped for the entrance: the outer span is the word's window,
// the inner one is what rises through it. The text reads as it was given, with single
// spaces between the words.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';

@Component({
  selector: 'app-neue-words',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    @for (word of words(); track $index) {
      <span class="nv-w"
        ><span class="nv-w__i">{{ word }}</span></span
      >
      @if (!$last) {
        <ng-container>{{ space }}</ng-container>
      }
    }
  `,
})
export class NeueWordsComponent {
  readonly text = input.required<string>();

  /** Between two words: written as a binding, since a template drops the white space between its tags. */
  protected readonly space = ' ';

  protected readonly words = computed(() =>
    this.text()
      .split(/\s+/)
      .filter((word) => word !== ''),
  );
}
