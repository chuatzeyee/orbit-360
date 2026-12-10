import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { OrbitComponent } from '../orbit/orbit.component';

/**
 * The hero band: a card lit with the dawn
 * gradient, used only on the administrators' home, My feedback, the report cover and
 * the submitted page. With `art`, a large quiet Orbit is cropped at its right edge,
 * behind the content. What the band holds is projected; it brings no heading of its own.
 */
@Component({
  selector: 'app-hero-band',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [OrbitComponent],
  host: { class: 'hero-band' },
  template: `
    @if (art()) {
      <app-orbit class="hero-art" variant="halo" [size]="460" />
    }
    <ng-content />
  `,
  styles: `
    :host {
      position: relative;
      isolation: isolate;
      display: block;
      overflow: hidden;
      padding: clamp(var(--space-6), 3.6vw, 44px);
      border: var(--border-hair);
      border-radius: var(--radius-hero);
      background: var(--dawn);
      box-shadow: var(--shadow-2);
    }
    .hero-art {
      position: absolute;
      z-index: -1;
      right: -90px;
      top: 50%;
      transform: translateY(-50%);
      pointer-events: none;
    }
    @media (max-width: 640px) {
      .hero-art {
        right: -200px;
        opacity: 0.6;
      }
    }
  `,
})
export class HeroBandComponent {
  /** Shows the cropped Orbit at the right edge. */
  readonly art = input(false);
}
