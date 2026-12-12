import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  SITE_SETTINGS_ROUTES,
  type SiteSettings,
  type UpdateSiteSettingsRequest,
} from '@orbit360/contract';
import { firstValueFrom } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';
import { SiteSettingsStore } from '../../core/site/site-settings.store';
import {
  LogoPickerComponent,
  type PickedLogo,
} from '../../platform/logo-picker.component';
import { LOGO_WORDS } from '../../platform/words';
import { initials } from '../../shared/ui';
import { saidOf } from './setup.words';

/** What the registration page adds to the address where the logo chosen there was not kept. */
export const LOGO_PARAM = 'logo';
export const LOGO_UNSAVED = 'unsaved';

/**
 * The organisation's mark on the first screen of the set-up: its logo, or
 * its initials until it has one. Pressing it chooses a picture, which is
 * framed in a square and kept at once; nothing asks for one. Where a logo
 * chosen while registering was not kept, it says so until one is.
 */
@Component({
  selector: 'app-setup-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LogoPickerComponent],
  // The first screen makes room under its crest while something is said here.
  host: { '[class.saying]': '!!said()' },
  template: `
    <app-logo-picker
      data-testid="setup-logo"
      [letters]="letters()"
      [logo]="logo()"
      [busy]="busy()"
      [disabled]="!can() || busy()"
      (picked)="picked($event)"
      (refused)="said.set($event)"
    />
    @if (said(); as said) {
      <p class="said" role="alert">{{ said }}</p>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: grid;
      justify-items: center;
    }
    /* Under the ring round the mark, not inside it: the mark stays where it is. */
    .said {
      position: absolute;
      top: calc(100% + 38px);
      left: 50%;
      width: max-content;
      max-width: min(300px, 82vw);
      transform: translateX(-50%);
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
  private readonly route = inject(ActivatedRoute, { optional: true });

  /** The organisation's name and logo are a super administrator's to set. */
  readonly can = input(true);

  protected readonly said = signal(
    this.route?.snapshot.queryParamMap.get(LOGO_PARAM) === LOGO_UNSAVED
      ? LOGO_WORDS.UNSAVED
      : '',
  );
  protected readonly busy = signal(false);

  protected readonly letters = computed(() =>
    initials(this.site.settings()?.companyName ?? ''),
  );
  protected readonly logo = computed(
    () => this.site.settings()?.logo?.dataUrl ?? null,
  );

  protected async picked(logo: PickedLogo | null): Promise<void> {
    const settings = this.site.settings();
    if (!logo || !settings || this.busy()) {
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
