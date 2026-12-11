import { TestBed } from '@angular/core/testing';
import type { SignedInPerson } from '@orbit360/contract';
import { someSettings, withLogo } from '../site/site.testing';
import { SiteSettingsStore } from '../site/site-settings.store';
import { THEME_KEY } from '../theme/theme.service';
import {
  HELD,
  HR,
  STAFF,
  entry,
  escape,
  found,
  renderPart,
  texts,
} from './shell.testing';
import { TopBarComponent } from './top-bar.component';

const render = (user: SignedInPerson | null, url?: string) =>
  renderPart(TopBarComponent, user, url);

const panel = (bar: HTMLElement) =>
  found<HTMLElement>(bar, '#top-account-panel');
const avatar = (bar: HTMLElement) =>
  found<HTMLButtonElement>(bar, 'button.avatar');

describe('TopBarComponent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('holds the brand and the theme control, and nothing else, when nobody is signed in', async () => {
    const { root } = await render(null, '/sign-in');

    expect(root.classList.contains('signed-out')).toBe(true);
    expect(texts(root, 'a.brand b')).toEqual(['Orbit']);
    expect(
      root.querySelector('app-theme-choice [role="radiogroup"]'),
    ).not.toBeNull();
    expect(
      root.querySelectorAll('nav, .avatar, #top-account-panel'),
    ).toHaveLength(0);
    expect(texts(root, 'button')).toEqual(['Light', 'Dark', 'Device']);
  });

  it('shows a signed-in person the brand, the theme toggle and their avatar, named for them', async () => {
    const { root } = await render(STAFF);

    expect(root.classList.contains('signed-out')).toBe(false);
    expect(found(root, 'a.brand').getAttribute('href')).toBe('/survey');
    expect(root.querySelector('a.brand small')).toBeNull();
    expect(root.querySelector('app-theme-toggle button')).not.toBeNull();
    expect(avatar(root).getAttribute('aria-label')).toBe(
      'Account: Kolby Jay Webb',
    );
    expect(avatar(root).textContent?.trim()).toBe('KJ');
  });

  it('opens the account panel on the avatar and closes it on Escape, with focus back on the avatar', async () => {
    const { root, settle } = await render(HR, '/admin');
    expect(panel(root).hidden).toBe(true);
    expect(avatar(root).getAttribute('aria-controls')).toBe(panel(root).id);

    avatar(root).click();
    settle();
    expect(panel(root).hidden).toBe(false);
    expect(avatar(root).getAttribute('aria-expanded')).toBe('true');

    escape();
    settle();
    expect(panel(root).hidden).toBe(true);
    expect(document.activeElement).toBe(avatar(root));
  });

  it('offers Match my device in the panel, since the toggle offers Light and Dark alone', async () => {
    localStorage.setItem(THEME_KEY, 'dark');
    const { root } = await render(STAFF);

    expect(texts(panel(root), 'a, button')).toEqual([
      'Data protection',
      'Match my device',
      'Sign out',
    ]);
  });

  it('stores device as the choice on Match my device, and closes', async () => {
    localStorage.setItem(THEME_KEY, 'dark');
    const { root, settle } = await render(STAFF);
    avatar(root).click();
    settle();

    entry(panel(root), 'Match my device')?.click();
    settle();

    expect(localStorage.getItem(THEME_KEY)).toBe('device');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(panel(root).hidden).toBe(true);
    expect(document.activeElement).toBe(avatar(root));
  });

  it('does not offer Match my device while the theme follows the device', async () => {
    localStorage.setItem(THEME_KEY, 'device');
    const { root } = await render(STAFF);

    expect(entry(panel(root), 'Match my device')).toBeUndefined();
  });

  it('offers only Sign out while the password is temporary', async () => {
    localStorage.setItem(THEME_KEY, 'device');
    const { root } = await render(HELD, '/change-password');

    expect(texts(panel(root), 'a, button')).toEqual(['Sign out']);
  });

  describe('the company of the site settings', () => {
    it('is never drawn when nobody is signed in: the signed-out pages are Orbit’s alone', async () => {
      const { root, settle } = await renderPart(TopBarComponent, null);
      TestBed.inject(SiteSettingsStore).set(withLogo());
      settle();
      expect(root.querySelector('app-brand .name, app-brand img')).toBeNull();
    });

    it('stands beside the product mark, with its logo as a picture, for a signed-in person', async () => {
      const { root, settle } = await renderPart(TopBarComponent, STAFF);
      expect(root.querySelector('app-company-mark')).toBeNull();
      TestBed.inject(SiteSettingsStore).set(withLogo());
      settle();
      expect(root.querySelector('app-brand .name')?.textContent).toBe(
        'Larkfield Works',
      );
      expect(root.querySelector('app-brand img')?.getAttribute('src')).toMatch(
        /^data:image\/svg\+xml;base64,/,
      );
      expect(
        root.querySelector('app-brand a')?.getAttribute('aria-label'),
      ).toBe('Orbit home');
    });

    it('leads with the organisation: its name comes before Orbit’s mark, and is shown on a phone beside its logo', async () => {
      const { root, settle } = await renderPart(TopBarComponent, STAFF);
      TestBed.inject(SiteSettingsStore).set(withLogo());
      settle();
      const brand = root.querySelector('app-brand') as HTMLElement;
      const name = brand.querySelector('.name') as HTMLElement;
      const orbit = brand.querySelector('a.brand') as HTMLElement;
      expect(
        name.compareDocumentPosition(orbit) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(name.classList.contains('vh')).toBe(false);
      expect(brand.querySelector('.company')?.classList.contains('lead')).toBe(
        true,
      );
    });

    it('shows the name where no logo is set', async () => {
      const { root, settle } = await renderPart(TopBarComponent, STAFF);
      TestBed.inject(SiteSettingsStore).set(someSettings());
      settle();
      expect(root.querySelector('app-brand img')).toBeNull();
      expect(root.querySelector('app-brand .name')?.textContent).toBe(
        'Larkfield Works',
      );
    });
  });
});
