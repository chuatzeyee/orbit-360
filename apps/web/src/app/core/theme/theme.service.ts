import { Injectable, computed, signal } from '@angular/core';

export type Theme = 'light' | 'dark';

/** What the person has chosen: a theme, or to follow the device. */
export type ThemeChoice = Theme | 'device';

/** The one key this product keeps in the browser. */
export const THEME_KEY = 'orbit360.theme';

const DEVICE_IS_DARK = '(prefers-color-scheme: dark)';

/**
 * Owns the theme once the application has started.
 * public/theme-init.js applies the same rule before the first paint: light unless a
 * choice is stored; a stored "dark" is dark; a stored "device" follows the device's
 * setting and its changes. Nothing stored, storage refused, or any other value is light,
 * whatever the device says.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly device = window.matchMedia(DEVICE_IS_DARK);

  /** The person's own choice; null while nothing (recognised) is stored. */
  private readonly stored = signal<ThemeChoice | null>(readChoice());
  private readonly deviceTheme = signal<Theme>(themeOf(this.device.matches));

  /** The choice in force: light when nothing is stored. */
  readonly choice = computed<ThemeChoice>(() => this.stored() ?? 'light');
  readonly theme = computed<Theme>(() => {
    const choice = this.choice();
    return choice === 'device' ? this.deviceTheme() : choice;
  });
  /** True while the theme follows the device's setting. */
  readonly followsDevice = computed(() => this.choice() === 'device');
  /** True while a choice is in force: stored, or held for this visit where storage is refused. */
  readonly hasStoredChoice = computed(() => this.stored() !== null);

  constructor() {
    this.device.addEventListener('change', (event) => {
      this.deviceTheme.set(themeOf(event.matches));
      this.apply();
    });
    this.apply();
  }

  /** Light, dark or the device's setting, at once, and remembered. */
  choose(choice: ThemeChoice): void {
    this.stored.set(choice);
    quietly(() => localStorage.setItem(THEME_KEY, choice));
    this.apply();
  }

  /** Switches to the theme not now shown and remembers it. */
  toggle(): void {
    this.choose(this.theme() === 'dark' ? 'light' : 'dark');
  }

  /** Follows the device from now on, and remembers that. */
  matchDevice(): void {
    this.choose('device');
  }

  private apply(): void {
    document.documentElement.setAttribute('data-theme', this.theme());
  }
}

function themeOf(deviceIsDark: boolean): Theme {
  return deviceIsDark ? 'dark' : 'light';
}

function readChoice(): ThemeChoice | null {
  const stored = quietly(() => localStorage.getItem(THEME_KEY));
  return stored === 'light' || stored === 'dark' || stored === 'device'
    ? stored
    : null;
}

/** Storage may be refused. The theme then holds for the visit and no error is shown. */
function quietly<T>(useStorage: () => T): T | null {
  try {
    return useStorage();
  } catch {
    return null;
  }
}
