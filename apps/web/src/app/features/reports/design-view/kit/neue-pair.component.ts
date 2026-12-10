// Self beside others on one track: the others' figure as the filled mark, the person's
// own as an outlined one. Each is placed by a share of the track, never printed. A mark
// with no figure behind it is not drawn, so others stand alone where the person gave
// no rating of their own.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';

const held = (at: number | null): number | null =>
  at === null || Number.isNaN(at) ? null : Math.min(1, Math.max(0, at));

@Component({
  selector: 'app-neue-pair',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'nv-bar nv-pair', 'aria-hidden': 'true' },
  template: `
    <i
      class="nv-bar__track"
      [attr.data-in]="still() ? null : 'rule'"
      [attr.data-o]="o()"
    ></i>
    @if (selfShare() !== null) {
      <span
        class="nv-bar__at nv-bar__at--self"
        [attr.data-in]="still() ? null : 'fade'"
        [attr.data-o]="o() + 1"
        [style.--nv-at]="selfShare()"
      ></span>
    }
    @if (othersShare() !== null) {
      <span
        class="nv-bar__at"
        [attr.data-in]="still() ? null : 'fade'"
        [attr.data-o]="o() + 2"
        [style.--nv-at]="othersShare()"
      ></span>
    }
  `,
})
export class NeuePairComponent {
  /** Where the others' mark stands, from 0 to 1; null for no mark. */
  readonly others = input<number | null>(null);
  /** Where the person's own mark stands; null where they gave no rating. */
  readonly self = input<number | null>(null);
  /** Drawn with no entrance of its own: the block it stands in asked for none. */
  readonly still = input(false);
  /** The stagger order of the track; the marks follow it. */
  readonly o = input(0);

  protected readonly othersShare = computed(() => held(this.others()));
  protected readonly selfShare = computed(() => held(this.self()));
}
