import { TestBed } from '@angular/core/testing';
import { DEVICE_IS_DARK, standInForMatchMedia } from './match-media.stand-in';
import { THEME_CASES } from './theme-cases';
import { THEME_KEY, ThemeService } from './theme.service';

interface Device {
  /** The device's own setting changes while the page is open. */
  change(isDark: boolean): void;
}

function deviceSetTo(isDark: boolean): Device {
  const device = standInForMatchMedia({ [DEVICE_IS_DARK]: isDark });
  return { change: (nowDark) => device.set(DEVICE_IS_DARK, nowDark) };
}

function refuseStorage(): void {
  const refuse = () => {
    throw new Error('storage is refused');
  };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse);
}

const shownTheme = () => document.documentElement.getAttribute('data-theme');
const start = () => TestBed.inject(ThemeService);

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('when the application starts', () => {
    for (const testCase of THEME_CASES) {
      it(testCase.title, () => {
        deviceSetTo(testCase.deviceIsDark);
        if (testCase.stored === 'refused') {
          refuseStorage();
        } else if (testCase.stored !== null) {
          localStorage.setItem(THEME_KEY, testCase.stored);
        }

        expect(start().theme()).toBe(testCase.expected);
        expect(shownTheme()).toBe(testCase.expected);
      });
    }

    it('reports a stored choice only when the stored value is a choice', () => {
      deviceSetTo(false);
      localStorage.setItem(THEME_KEY, 'sepia');

      expect(start().hasStoredChoice()).toBe(false);
    });
  });

  describe('the theme control', () => {
    it('switches a light page with nothing stored to dark at once and stores the choice', () => {
      deviceSetTo(false);
      const service = start();

      service.toggle();

      expect(service.theme()).toBe('dark');
      expect(shownTheme()).toBe('dark');
      expect(localStorage.getItem(THEME_KEY)).toBe('dark');
      expect(service.hasStoredChoice()).toBe(true);
    });

    it('switches a dark page that follows the device to light and stores the choice', () => {
      deviceSetTo(true);
      localStorage.setItem(THEME_KEY, 'device');
      const service = start();
      expect(shownTheme()).toBe('dark');

      service.toggle();

      expect(shownTheme()).toBe('light');
      expect(localStorage.getItem(THEME_KEY)).toBe('light');
    });

    it('switches a chosen theme to the other and back', () => {
      deviceSetTo(false);
      localStorage.setItem(THEME_KEY, 'light');
      const service = start();

      service.toggle();
      expect(shownTheme()).toBe('dark');
      expect(localStorage.getItem(THEME_KEY)).toBe('dark');

      service.toggle();
      expect(shownTheme()).toBe('light');
      expect(localStorage.getItem(THEME_KEY)).toBe('light');
    });

    it('keeps nothing in the browser but the one key', () => {
      deviceSetTo(false);

      start().toggle();

      expect(Object.keys(localStorage)).toEqual([THEME_KEY]);
      expect(sessionStorage.length).toBe(0);
    });
  });

  describe('Device', () => {
    it('stores device as the choice and follows the device from then on', () => {
      const device = deviceSetTo(false);
      localStorage.setItem(THEME_KEY, 'dark');
      const service = start();
      expect(service.followsDevice()).toBe(false);

      service.matchDevice();

      expect(localStorage.getItem(THEME_KEY)).toBe('device');
      expect(service.choice()).toBe('device');
      expect(service.followsDevice()).toBe(true);
      expect(shownTheme()).toBe('light');

      device.change(true);
      expect(shownTheme()).toBe('dark');
    });

    it('takes each of the three choices at once and stores it', () => {
      deviceSetTo(true);
      const service = start();
      expect(service.choice()).toBe('light');

      service.choose('dark');
      expect(shownTheme()).toBe('dark');
      expect(localStorage.getItem(THEME_KEY)).toBe('dark');

      service.choose('light');
      expect(shownTheme()).toBe('light');
      expect(localStorage.getItem(THEME_KEY)).toBe('light');

      service.choose('device');
      expect(shownTheme()).toBe('dark');
      expect(localStorage.getItem(THEME_KEY)).toBe('device');
    });
  });

  describe('the device setting changes while a page is open', () => {
    it('follows the device from dark to light without a reload when device is the choice', () => {
      const device = deviceSetTo(true);
      localStorage.setItem(THEME_KEY, 'device');
      const service = start();
      expect(shownTheme()).toBe('dark');

      device.change(false);

      expect(service.theme()).toBe('light');
      expect(shownTheme()).toBe('light');
      expect(localStorage.getItem(THEME_KEY)).toBe('device');
    });

    it('stays light when nothing is stored and the device turns dark', () => {
      const device = deviceSetTo(false);
      const service = start();

      device.change(true);

      expect(service.theme()).toBe('light');
      expect(shownTheme()).toBe('light');
      expect(localStorage.getItem(THEME_KEY)).toBeNull();
    });

    it('leaves a chosen theme alone when the device changes', () => {
      const device = deviceSetTo(false);
      localStorage.setItem(THEME_KEY, 'light');
      const service = start();

      device.change(true);

      expect(service.theme()).toBe('light');
      expect(shownTheme()).toBe('light');
    });
  });

  describe('storage is refused', () => {
    it('still switches the theme for the visit and shows no error', () => {
      deviceSetTo(false);
      refuseStorage();
      const service = start();

      expect(() => service.toggle()).not.toThrow();
      expect(service.theme()).toBe('dark');
      expect(shownTheme()).toBe('dark');

      expect(() => service.matchDevice()).not.toThrow();
      expect(shownTheme()).toBe('light');
    });
  });
});
