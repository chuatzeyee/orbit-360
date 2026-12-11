import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  SITE_SETTINGS_ROUTES,
  type SiteSettings,
  type UpdateSiteSettingsRequest,
} from '@orbit360/contract';
import { firstValueFrom } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { SiteSettingsStore } from '../../core/site/site-settings.store';
import { IconComponent, initials } from '../../shared/ui';
import { readLogoFile } from '../admin/site-settings/logo-file';
import { LOGO_REFUSED } from '../admin/site-settings/site-settings-words';
import { saidOf } from './setup.words';

/**
 * The organisation's mark on the first screen of the set-up: its logo, or
 * its initials until it has one. Pressing it chooses a picture, which is
 * kept at once; nothing asks for one.
 */
@Component({
  selector: 'app-setup-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <input
      #file
      type="file"
      hidden
      accept="image/png,image/jpeg,image/webp,image/svg+xml"
      (change)="chosen(file)"
    />
    <button
      type="button"
      class="mark"
      [class.has]="!!logo()"
      [attr.aria-label]="logo() ? 'Change logo' : 'Add a logo'"
      [attr.aria-busy]="busy() ? 'true' : null"
      [disabled]="!can()"
      data-testid="setup-logo"
      (click)="file.click()"
    >
      @if (logo(); as logo) {
        <img [src]="logo" alt="" />
      } @else {
        <span aria-hidden="true">{{ letters() }}</span>
      }
      @if (can()) {
        <span class="badge" aria-hidden="true"
          ><app-icon [name]="logo() ? 'edit' : 'add'" [size]="14"
        /></span>
      }
    </button>
    @if (said(); as said) {
      <p class="said" role="alert">{{ said }}</p>
    }
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      gap: var(--space-2);
    }
    .mark {
      position: relative;
      display: grid;
      place-items: center;
      width: 88px;
      height: 88px;
      padding: 0;
      border: 0;
      border-radius: var(--radius-round);
      background: var(--royal-wash);
      color: var(--royal-deep);
      font: 600 1.625rem/1 var(--font-body);
      cursor: pointer;
    }
    .mark:disabled {
      cursor: default;
    }
    .mark.has {
      background: var(--paper-raised);
      box-shadow: inset 0 0 0 1px var(--rule);
    }
    .mark img {
      max-width: 64%;
      max-height: 64%;
      object-fit: contain;
    }
    .badge {
      position: absolute;
      right: -2px;
      bottom: -2px;
      display: grid;
      place-items: center;
      width: 28px;
      height: 28px;
      border-radius: var(--radius-round);
      background: var(--paper-raised);
      color: var(--ink-2);
      box-shadow: 0 0 0 1px var(--rule-2);
    }
    .said {
      max-width: 280px;
      margin: 0;
      color: var(--rose-deep);
      font: var(--type-small);
      text-align: center;
    }
  `,
})
export class SetupLogoComponent {
  private readonly api = inject(ApiClientService);
  private readonly site = inject(SiteSettingsStore);

  protected readonly said = signal('');
  protected readonly busy = signal(false);
  /** The organisation's name and logo are a super administrator's to set. */
  readonly can = input(true);

  protected readonly letters = computed(() =>
    initials(this.site.settings()?.companyName ?? ''),
  );
  protected readonly logo = computed(
    () => this.site.settings()?.logo?.dataUrl ?? null,
  );

  protected async chosen(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    const settings = this.site.settings();
    if (!file || !settings || this.busy()) {
      return;
    }
    const logo = await readLogoFile(file);
    if (!logo.ok) {
      this.said.set(LOGO_REFUSED[logo.reason]);
      return;
    }
    const body: UpdateSiteSettingsRequest = {
      companyName: settings.companyName,
      logo: { dataUrl: logo.dataUrl },
      copyrightLine: settings.copyrightLine,
      privacyPolicy: settings.privacyPolicy.content,
      termsOfUse: settings.termsOfUse.content,
      editCounter: settings.editCounter,
    };
    this.busy.set(true);
    this.said.set('');
    try {
      this.site.set(
        await firstValueFrom(
          this.api.put<SiteSettings>(SITE_SETTINGS_ROUTES.update, body),
        ),
      );
    } catch (error) {
      this.said.set(saidOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}
