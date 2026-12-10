// The bar of a scale: a track drawn from its start, a tick a value where asked, and a
// mark placed along it. The mark is placed by a share of the track, which may come from
// an unrounded number; that number is never printed. No mark where there is no figure.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';

@Component({
  selector: 'app-neue-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'nv-bar', 'aria-hidden': 'true' },
  template: `
    <i
      class="nv-bar__track"
      [attr.data-in]="still() ? null : 'rule'"
      [attr.data-o]="o()"
    ></i>
    @if (ticks().length) {
      <span
        class="nv-bar__steps"
        [attr.data-in]="still() ? null : 'ticks'"
        [attr.data-o]="o() + 1"
      >
        @for (tick of ticks(); track tick) {
          <i></i>
        }
      </span>
    }
    @if (share() !== null) {
      <span
        class="nv-bar__at"
        [attr.data-in]="still() ? null : 'fade'"
        [attr.data-o]="o() + 2"
        [style.--nv-at]="share()"
      ></span>
    }
  `,
})
export class NeueBarComponent {
  /** Where the mark stands, from 0 at the start of the track to 1 at its end; null for no mark. */
  readonly at = input<number | null>(null);
  /** How many values the scale has: a tick each. None by default. */
  readonly steps = input(0);
  /** Drawn with no entrance of its own: the block it stands in asked for none. */
  readonly still = input(false);
  /** The stagger order of the track; the ticks and the mark follow it. */
  readonly o = input(0);

  protected readonly ticks = computed(() =>
    Array.from(
      { length: Math.max(0, Math.trunc(this.steps()) || 0) },
      (_, at) => at,
    ),
  );

  /** The share held between the two ends of the track. */
  protected readonly share = computed(() => {
    const at = this.at();
    return at === null || Number.isNaN(at)
      ? null
      : Math.min(1, Math.max(0, at));
  });
}
