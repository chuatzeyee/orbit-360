import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  input,
} from '@angular/core';
import { RING_TICKS } from './hero-ring.data';

/**
 * The ring: a hairline circle and one tick for each page of the example
 * report. It is a picture and says nothing to a reader; whatever stands in
 * its middle is the caller's. Its ticks carry what the reel's own ring
 * carries (the page, the chapter, the angle), so the reel's flight between
 * a ring and a strip works on it unchanged.
 */
@Component({
  selector: 'app-lp-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'lp-ring-seat' },
  template: `
    <div class="nv-ring lp-ring" aria-hidden="true" [attr.data-in]="enter()">
      <i class="lp-ring__line"></i>
      @for (tick of ticks; track tick.index) {
        <i
          class="nv-ring__t"
          [attr.data-i]="tick.index"
          [attr.data-g]="tick.chapter"
          [class.is-dim]="lit() !== null && lit() !== tick.chapter"
          [style.--nv-a]="tick.degrees + 'deg'"
        ></i>
      }
    </div>
    <div class="lp-ring__hub"><ng-content /></div>
  `,
})
export class LandingRingComponent {
  /** The entrance the ring is played by: `orbit` opens it where it stands, `ring` brings its ticks down from the strip. */
  readonly enter = input<'orbit' | 'ring'>('orbit');

  /** The chapter whose ticks are lit while the others stand back; all of them where none is given. */
  readonly lit = input<number | null>(null);

  protected readonly ticks = RING_TICKS;
}
