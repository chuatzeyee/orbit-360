import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrbitComponent } from '../../shared/ui/orbit/orbit.component';
import { CompanyMarkComponent } from '../site/company-mark.component';
import { SiteSettingsStore } from '../site/site-settings.store';

/**
 * The product's mark and name: the Orbit and "360"
 * in the display face, which link to the person's own first page; beside them, after
 * a hairline, the company the site settings name, with its logo where one is set.
 * `compact` draws a smaller mark, for the phone's top bar, where a company with a logo
 * is shown by the logo alone.
 */
@Component({
  selector: 'app-brand',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, OrbitComponent, CompanyMarkComponent],
  template: `
    <a class="brand" [routerLink]="home()" aria-label="Orbit 360 home">
      <app-orbit [size]="compact() ? 26 : 30" [draw]="false" />
      <span class="words" aria-hidden="true"><b>360</b></span>
    </a>
    @if (company()) {
      <span class="rule" aria-hidden="true"></span>
      <app-company-mark [compact]="compact()" [logoAlone]="compact()" />
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 10px;
      min-width: 0;
    }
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
    .rule {
      flex: none;
      width: 1px;
      height: 22px;
      background: var(--rule-2);
    }
  `,
})
export class BrandComponent {
  readonly home = input.required<string>();
  readonly compact = input(false);

  /** Whether the site settings name a company yet. */
  private readonly store = inject(SiteSettingsStore);
  protected readonly company = computed(
    () => !!this.store.settings()?.companyName,
  );
}
