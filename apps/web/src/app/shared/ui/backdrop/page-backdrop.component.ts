import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  inject,
} from '@angular/core';

/** The class on <html> that pauses every backdrop loop while the tab is hidden. */
export const BACKDROP_PAUSED = 'bg-paused';

/** The four arcs of the backdrop Orbit: dash offset and gradient, self at 12 o'clock. */
const ARCS = [
  { offset: 32, stroke: 'url(#bd-a)' },
  { offset: -58, stroke: 'url(#bd-b)' },
  { offset: -148, stroke: 'url(#bd-c)' },
  { offset: -238, stroke: 'url(#bd-d)' },
] as const;

/**
 * The page backdrop, mounted once in the shell:
 * a slowly drifting aurora, a large cropped Orbit with an inner echo and three hairline
 * ripples, and a static grain. It is decoration only: hidden from assistive technology,
 * never under text, paused while the tab is hidden, still under reduced motion and
 * absent from print. Fewer than 30 nodes; every loop animates transform only.
 */
@Component({
  selector: 'app-page-backdrop',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'backdrop' },
  templateUrl: './page-backdrop.component.html',
  styleUrl: './page-backdrop.component.scss',
})
export class PageBackdropComponent {
  protected readonly arcs = ARCS;

  constructor() {
    const document = inject(DOCUMENT);
    const root = document.documentElement;
    const onVisibility = () =>
      root.classList.toggle(BACKDROP_PAUSED, document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      root.classList.remove(BACKDROP_PAUSED);
    });
  }
}
