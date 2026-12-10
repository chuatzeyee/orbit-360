// The one table of cases for the rule.
// It drives the tests of public/theme-init.js and of ThemeService, so that the start-up
// script and the service cannot come to disagree. It is test data: nothing in the
// application imports it.
//
// Light is the default whatever the device says:
// only a stored "dark" gives dark, and a stored "device" follows the device.

export interface ThemeCase {
  readonly title: string;
  /** What the browser holds under the theme key; 'refused' means that reading storage throws. */
  readonly stored: string | null | 'refused';
  readonly deviceIsDark: boolean;
  readonly expected: 'light' | 'dark';
}

export const THEME_CASES: readonly ThemeCase[] = [
  {
    title: 'a stored choice of light wins over a device set to dark',
    stored: 'light',
    deviceIsDark: true,
    expected: 'light',
  },
  {
    title: 'a stored choice of dark wins over a device set to light',
    stored: 'dark',
    deviceIsDark: false,
    expected: 'dark',
  },
  {
    title: 'nothing stored on a device set to dark is light',
    stored: null,
    deviceIsDark: true,
    expected: 'light',
  },
  {
    title: 'nothing stored on a device set to light is light',
    stored: null,
    deviceIsDark: false,
    expected: 'light',
  },
  {
    title: 'a stored choice of device follows a device set to dark',
    stored: 'device',
    deviceIsDark: true,
    expected: 'dark',
  },
  {
    title: 'a stored choice of device follows a device set to light',
    stored: 'device',
    deviceIsDark: false,
    expected: 'light',
  },
  {
    title:
      'storage that refuses to be read is light on a device set to dark',
    stored: 'refused',
    deviceIsDark: true,
    expected: 'light',
  },
  {
    title:
      'storage that refuses to be read is light on a device set to light',
    stored: 'refused',
    deviceIsDark: false,
    expected: 'light',
  },
  {
    title: 'a stored value that is no choice is ignored',
    stored: 'sepia',
    deviceIsDark: true,
    expected: 'light',
  },
  {
    title: 'a stored value in another letter case is ignored',
    stored: 'Dark',
    deviceIsDark: false,
    expected: 'light',
  },
  {
    title: 'a stored Device in another letter case is ignored',
    stored: 'Device',
    deviceIsDark: true,
    expected: 'light',
  },
];
