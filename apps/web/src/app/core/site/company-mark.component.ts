import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { FrontDoor } from './front-door';
import { SiteSettingsStore } from './site-settings.store';

/**
 * The company the site belongs to: its logo, where one is set, and its name.
 * The logo is a picture in an `img` element and nothing else, so a vector
 * logo is never part of the page's own markup. The name is beside it as
 * text, so the picture itself needs no words. Nothing is drawn until the
 * settings have been read.
 */
@Component({
  selector: 'app-company-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (name(); as name) {
      <span class="company" [class.compact]="compact()">
        @if (logo(); as logo) {
          <img class="logo" [src]="logo" alt="" />
        }
        <span class="name" [class.vh]="nameHidden()">{{ name }}</span>
      </span>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
    .company {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      color: var(--ink-2);
      font: 600 0.875rem/1.2 var(--font-body, inherit);
    }
    .logo {
      display: block;
      flex: none;
      width: auto;
      max-width: 96px;
      height: 28px;
      object-fit: contain;
    }
    .compact .logo {
      height: 24px;
      max-width: 72px;
    }
    .name {
      overflow-wrap: anywhere;
    }
  `,
})
export class CompanyMarkComponent {
  /** A smaller logo, for the phone's top bar. */
  readonly compact = input(false);
  /** Where there is a logo, keep the name for screen readers only: for a place too narrow for both. */
  readonly logoAlone = input(false);

  private readonly store = inject(SiteSettingsStore);

  private readonly door = inject(FrontDoor);

  /** At the front door of a build that offers Google sign-in there is no company yet: the product's own name stands. */
  protected readonly name = computed(() =>
    this.door.orbitOnly()
      ? 'Orbit'
      : (this.store.settings()?.companyName ?? null),
  );
  protected readonly logo = computed(() =>
    this.door.orbitOnly()
      ? null
      : (this.store.settings()?.logo?.dataUrl ?? null),
  );
  protected readonly nameHidden = computed(
    () => this.logoAlone() && this.logo() !== null,
  );
}
