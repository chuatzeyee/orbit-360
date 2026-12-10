import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal } from '@angular/core';

const TEXT_AFTER_MS = 1000;

/**
 * The loading placeholder: blocks
 * where the content will be, inside a region reported as busy, with a 1.2-second
 * shimmer that stops under reduced motion; never a spinner page. `card` draws them as a
 * card (a tile and lines). If loading lasts a second, a line of text says what is
 * loading. Blocks of another shape may be projected, with `lines` set to 0.
 *
 * The line is plain text, not a live region: assistive technology holds back changes
 * inside a busy region. The end of loading is announced by the view that was loading.
 */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'skeleton', 'aria-busy': 'true', '[class.card]': 'card()', '[class.pad]': 'card()' },
  template: `
    @if (card()) {
      <span class="skel skel-tile"></span>
    }
    @for (line of blocks(); track line) {
      <span class="skel"></span>
    }
    <ng-content />
    @if (late() && label()) {
      <p class="small skel-text">{{ label() }}</p>
    }
  `,
})
export class SkeletonComponent {
  /** What is loading, as it is said after a second: "Loading the report". */
  readonly label = input.required<string>();
  readonly lines = input(3);
  /** Drawn as a card: the shape of the card the content will fill. */
  readonly card = input(false);

  protected readonly blocks = computed(() => Array.from({ length: this.lines() }, (_, i) => i));
  protected readonly late = signal(false);

  constructor() {
    const timer = setTimeout(() => this.late.set(true), TEXT_AFTER_MS);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
  }
}
