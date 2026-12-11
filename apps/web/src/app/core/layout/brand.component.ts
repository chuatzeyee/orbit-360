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
import { ShellNav } from './shell-nav';

/**
 * Whose pages these are. For a signed-in person that is their organisation:
 * its name leads, with its logo where one is set, and Orbit's own mark
 * follows after a hairline, smaller, as the link to the person's first page.
 * Signed out there is no organisation to name, and the product's mark and
 * name, "Orbit" in the display face, stand alone. `compact` is for the
 * phone's top bar: the organisation's name is kept on one line and Orbit is
 * its mark alone.
 */
@Component({
  selector: 'app-brand',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, OrbitComponent, CompanyMarkComponent],
  template: `
    @if (company()) {
      <app-company-mark [compact]="compact()" [lead]="true" />
      <span class="rule" aria-hidden="true"></span>
    }
    <a
      class="brand"
      [class.second]="company()"
      [routerLink]="home()"
      aria-label="Orbit home"
    >
      <app-orbit
        [size]="company() ? 20 : compact() ? 26 : 30"
        [draw]="false"
      />
      @if (!(company() && compact())) {
        <span class="words" aria-hidden="true"><b>Orbit</b></span>
      }
    </a>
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
      min-width: var(--target-min);
      min-height: var(--target-min);
      justify-content: center;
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
      letter-spacing: 0;
    }
    .second {
      flex: none;
      gap: 6px;
      color: var(--ink-3);
    }
    .second b {
      font-size: 0.9375rem;
    }
    /* In the phone's bar the brand is one row; on the narrowest phones the
       organisation's name has it alone, and the tab bar's Home is the way home. */
    :host-context(app-top-bar:not(.signed-out)) {
      flex-wrap: nowrap;
    }
    @media (max-width: 359px) {
      :host-context(app-top-bar:not(.signed-out)) .rule,
      :host-context(app-top-bar:not(.signed-out)) .second {
        display: none;
      }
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

  private readonly store = inject(SiteSettingsStore);
  private readonly nav = inject(ShellNav);
  /** Whether somebody is signed in to an organisation whose settings name it. */
  protected readonly company = computed(
    () => !!this.nav.person() && !!this.store.settings()?.companyName.trim(),
  );
}
