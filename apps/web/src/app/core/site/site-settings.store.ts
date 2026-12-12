import {
  EnvironmentProviders,
  Injectable,
  computed,
  inject,
  provideAppInitializer,
  signal,
} from '@angular/core';
import {
  SITE_SETTINGS_ROUTES,
  structureWords,
  type OrgStructure,
  type SiteSettings,
} from '@orbit360/contract';
import { ApiClientService } from '../api/api-client.service';

/**
 * What the site says about whose it is, as every part of the shell reads it:
 * the company's name and logo, the copyright line and the two policies. It
 * holds values only, so a part that shows them needs nothing else to exist.
 * Nothing is shown of a company until the settings have been read.
 */
@Injectable({ providedIn: 'root' })
export class SiteSettingsStore {
  private readonly held = signal<SiteSettings | null>(null);
  private readonly unread = signal(false);

  /** The settings, or `null` until they have been read. */
  readonly settings = this.held.asReadonly();
  /** True when the last attempt to read them failed. */
  readonly failed = this.unread.asReadonly();
  /** The organisation's own words for its levels: the one lookup every page names a level through. */
  readonly words = computed(() => structureWords(this.held()?.structure));

  /** The settings as just read, or as just saved. */
  set(settings: SiteSettings): void {
    this.held.set(settings);
    this.unread.set(false);
  }

  /** The structure as just saved, so that every page speaks the new words at once. */
  setStructure(structure: OrgStructure): void {
    const { levels, nameLevelId, editCounter } = structure;
    this.held.update(
      (settings) =>
        settings && {
          ...settings,
          structure: {
            levels: levels.map(({ id, singular, plural }) => ({
              id,
              singular,
              plural,
            })),
            nameLevelId,
            editCounter,
          },
        },
    );
  }

  /** The settings could not be read. What was read before, if anything, stays. */
  fail(): void {
    this.unread.set(true);
  }
}

/** Reads the settings into the store: once when the application starts, and again when a page asks. */
@Injectable({ providedIn: 'root' })
export class SiteSettingsLoader {
  private readonly api = inject(ApiClientService);
  private readonly store = inject(SiteSettingsStore);

  load(): void {
    this.api.get<SiteSettings>(SITE_SETTINGS_ROUTES.read).subscribe({
      next: (settings) => this.store.set(settings),
      error: () => this.store.fail(),
    });
  }
}

/** Reads the site settings as the application starts, without holding the first page back. */
export function provideSiteSettings(): EnvironmentProviders {
  return provideAppInitializer(() => inject(SiteSettingsLoader).load());
}
