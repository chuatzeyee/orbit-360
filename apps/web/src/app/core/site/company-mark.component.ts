import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { SessionService } from '../auth/session.service';
import { SiteSettingsStore } from './site-settings.store';

/**
 * The organisation a person is signed in to: its logo, where one is set, and
 * its name, both from the organisation's own settings. Signed out nothing is
 * drawn: an organisation is named to its members only.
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
      <span class="company" [class.compact]="compact()" [class.lead]="lead()">
        @if (logo(); as logo) {
          <!-- Beside the name the picture needs no words; alone, it carries the name. -->
          <img class="logo" [src]="logo" [alt]="nameHidden() ? name : ''" />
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
      /* A light plate in the dark theme: see --logo-plate. */
      padding: var(--logo-plate-pad, 0);
      border-radius: 6px;
      background: var(--logo-plate, transparent);
    }
    .compact .logo {
      height: 24px;
      max-width: 72px;
    }
    .name {
      overflow-wrap: anywhere;
    }
    .lead {
      color: var(--ink);
      font: 600 1.0625rem/1.2 var(--font-body, inherit);
    }
    .lead.compact {
      font-size: 0.9375rem;
    }
    .lead.compact .name {
      overflow: hidden;
      max-width: 42vw;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class CompanyMarkComponent {
  /** A smaller logo, for the phone's top bar. */
  readonly compact = input(false);
  /** The organisation leads the line: its name is drawn as the first name of the page. */
  readonly lead = input(false);
  /** Where there is a logo, keep the name for screen readers only: for a place too narrow for both. */
  readonly logoAlone = input(false);

  private readonly store = inject(SiteSettingsStore);

  private readonly session = inject(SessionService);

  protected readonly name = computed(() =>
    this.session.person()
      ? this.store.settings()?.companyName.trim() || null
      : null,
  );
  protected readonly logo = computed(() =>
    this.session.person()
      ? (this.store.settings()?.logo?.dataUrl ?? null)
      : null,
  );
  protected readonly nameHidden = computed(
    () => this.logoAlone() && this.logo() !== null,
  );
}
