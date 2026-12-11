import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The hero band: a bordered band on paper with one lavender corner, used for the one
 * statement of a page. What the band holds is projected; it brings no heading of its own.
 */
@Component({
  selector: 'app-hero-band',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'hero-band' },
  template: `<ng-content />`,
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
    }
  `,
})
export class HeroBandComponent {}
