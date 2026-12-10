import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrbitComponent } from '../../shared/ui/orbit/orbit.component';

/**
 * The product's mark and name: the Orbit and "360"
 * in the display face. It links to the person's own first page. `compact` draws a
 * smaller mark, for the phone's top bar. The organisation is in the footer.
 */
@Component({
  selector: 'app-brand',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, OrbitComponent],
  template: `
    <a class="brand" [routerLink]="home()" aria-label="Orbit 360 home">
      <app-orbit [size]="compact() ? 26 : 30" [draw]="false" />
      <span class="words" aria-hidden="true"><b>360</b></span>
    </a>
  `,
  styles: `
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 4px 8px;
      border-radius: var(--radius-sm);
      color: var(--ink);
      text-decoration: none;
    }
    .words {
      display: grid;
    }
    b {
      font: 400 1.25rem/1 var(--font-display);
      letter-spacing: -0.01em;
    }
  `,
})
export class BrandComponent {
  readonly home = input.required<string>();
  readonly compact = input(false);
}
