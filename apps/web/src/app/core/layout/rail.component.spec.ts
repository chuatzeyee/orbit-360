import { TestBed } from '@angular/core/testing';
import type { SignedInPerson } from '@orbit360/contract';
import { ToastService } from '../../shared/services/toast.service';
import { THEME_KEY } from '../theme/theme.service';
import { RailComponent } from './rail.component';
import {
  HELD,
  HR,
  STAFF,
  entry,
  escape,
  found,
  press,
  renderPart,
  texts,
} from './shell.testing';

const render = (user: SignedInPerson | null, url?: string) =>
  renderPart(RailComponent, user, url);

const panel = (rail: HTMLElement) =>
  found<HTMLElement>(rail, '#rail-account-panel');
const card = (rail: HTMLElement) => found<HTMLButtonElement>(rail, 'button.me');

describe('RailComponent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  describe('what the rail holds', () => {
    it('shows a member of staff the brand, Your feedback with My feedback, the theme control and the account card', async () => {
      const { root } = await render(STAFF);

      expect(found(root, 'a.brand').getAttribute('aria-label')).toBe(
        'Orbit 360 home',
      );
      expect(found(root, 'a.brand').getAttribute('href')).toBe('/survey');
      expect(texts(root, '.group-label')).toEqual(['Your feedback']);
      expect(texts(root, 'nav[aria-label="Main"] a')).toEqual(['My feedback']);
      expect(
        root.querySelector('app-theme-choice [role="radiogroup"]'),
      ).not.toBeNull();
      expect(found(card(root), '.disc').textContent?.trim()).toBe('KJ');
      expect(texts(card(root), '.who b')).toEqual(['Koh Jun Wei']);
      expect(texts(card(root), '.who span')).toEqual(['Staff']);
    });

    it('shows a member of staff no item for reports or for any administration page', async () => {
      const { root } = await render(STAFF);

      expect(root.textContent).not.toMatch(
        /Dashboard|Cycles|People|Reports|Administration/,
      );
    });

    it('shows an administrator Administration, then Your feedback, under overline labels', async () => {
      const { root } = await render(HR, '/admin');

      expect(texts(root, '.group-label')).toEqual([
        'Administration',
        'Your feedback',
      ]);
      expect(
        texts(found(root, 'ul[aria-labelledby="rail-admin"]'), 'a'),
      ).toEqual([
        'Dashboard',
        'Surveys',
        'Cycles',
        'Reports',
        'Report templates',
        'People',
        'Organisation',
      ]);
      expect(texts(found(root, 'ul[aria-labelledby="rail-own"]'), 'a')).toEqual(
        ['My feedback'],
      );
      expect(found(root, 'a.brand').getAttribute('href')).toBe('/admin');
      expect(texts(card(root), '.who span')).toEqual(['HR administrator']);
    });

    it('draws the icon of each area beside its words, hidden from assistive technology', async () => {
      const { root } = await render(HR, '/admin');
      const links = Array.from(root.querySelectorAll('nav a'));

      expect(links).toHaveLength(8);
      for (const link of links) {
        const icon = found(link, 'svg');
        expect(icon.getAttribute('aria-hidden')).toBe('true');
        expect(link.textContent?.trim()).not.toBe('');
      }
      expect(found(links[0], 'use').getAttribute('href')).toBe('#i-dashboard');
      expect(found(links[7], 'use').getAttribute('href')).toBe('#i-inbox');
    });

    it('gives the navigation one name and no heading over a group', async () => {
      const { root } = await render(HR, '/admin');

      expect(
        Array.from(root.querySelectorAll('nav'), (nav) =>
          nav.getAttribute('aria-label'),
        ),
      ).toEqual(['Main']);
      expect(root.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
    });

    it('holds no control that does nothing', async () => {
      const { root } = await render(HR, '/admin');

      const buttons = Array.from(root.querySelectorAll('button')).filter(
        (button) => !button.closest('[hidden]'),
      );
      expect(
        buttons.map(
          (button) =>
            button.getAttribute('aria-label') ?? button.textContent?.trim(),
        ),
      ).toEqual([
        'Luminous',
        'Instrument',
        'Hybrid, Instrument x Luminous',
        'Light',
        'Dark',
        'Device',
        expect.stringContaining('Priya Nair'),
        'Sign out',
      ]);
      expect(root.textContent).not.toMatch(/notification/i);
    });
  });

  describe('the current section', () => {
    it('marks the item of the section current, for assistive technology, on a page two levels down', async () => {
      const { root } = await render(HR, '/admin/cycles/c-1/assignments');

      expect(texts(root, 'nav a[aria-current="page"]')).toEqual(['Cycles']);
    });

    it('moves the mark when another item is followed', async () => {
      const { root, router, settle } = await render(HR, '/admin');
      expect(texts(root, 'nav a[aria-current="page"]')).toEqual(['Dashboard']);

      await router.navigateByUrl('/admin/cycles');
      settle();

      expect(texts(root, 'nav a[aria-current="page"]')).toEqual(['Cycles']);
    });
  });

  describe('the account card and its panel', () => {
    it('starts closed, and the card says which panel it controls', async () => {
      const { root } = await render(STAFF);

      expect(panel(root).hidden).toBe(true);
      expect(card(root).getAttribute('aria-expanded')).toBe('false');
      expect(card(root).getAttribute('aria-controls')).toBe(panel(root).id);
    });

    it('opens on the card, reports itself expanded and shows the name and job title', async () => {
      const { root, settle } = await render(STAFF);

      card(root).click();
      settle();

      expect(panel(root).hidden).toBe(false);
      expect(card(root).getAttribute('aria-expanded')).toBe('true');
      expect(texts(panel(root), '.who b')).toEqual(['Koh Jun Wei']);
      expect(texts(panel(root), '.who span')).toEqual(['Senior Engineer']);
    });

    it('shows a job title only when the profile carries one', async () => {
      const { root } = await render(HR, '/admin');

      expect(texts(panel(root), '.who b')).toEqual(['Priya Nair']);
      expect(panel(root).querySelector('.who span')).toBeNull();
    });

    it('lists the account entries in order: the other look, Change password, then Sign out, with no theme entry beside the theme control', async () => {
      localStorage.setItem(THEME_KEY, 'dark');
      const { root } = await render(STAFF);

      expect(texts(panel(root), 'a, button')).toEqual([
        'Instrument look',
        'Change password',
        'Sign out',
      ]);
      expect(panel(root).getAttribute('role')).toBeNull();
      expect(
        panel(root).querySelector('[tabindex="-1"], [role="menuitem"]'),
      ).toBeNull();
    });

    it('closes on Escape and returns focus to the card', async () => {
      const { root, settle } = await render(STAFF);
      card(root).click();
      settle();
      entry(panel(root), 'Sign out')?.focus();

      escape();
      settle();

      expect(panel(root).hidden).toBe(true);
      expect(card(root).getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(card(root));
    });

    it('closes on a press outside and returns focus to the card, using the press up', async () => {
      const { root, settle } = await render(STAFF);
      card(root).click();
      settle();

      const event = press(document.body);
      settle();

      expect(panel(root).hidden).toBe(true);
      expect(document.activeElement).toBe(card(root));
      expect(event.defaultPrevented).toBe(true);
    });

    it('closes on a press on another control, and lets that control take focus', async () => {
      const { root, settle } = await render(STAFF);
      card(root).click();
      settle();

      const event = press(found(root, 'a.brand'));
      settle();

      expect(panel(root).hidden).toBe(true);
      expect(event.defaultPrevented).toBe(false);
    });

    it('stays open on a press inside the panel, and closes on the second press of the card', async () => {
      const { root, settle } = await render(STAFF);
      card(root).click();
      settle();

      press(found(panel(root), '.who'));
      settle();
      expect(panel(root).hidden).toBe(false);

      card(root).click();
      settle();
      expect(panel(root).hidden).toBe(true);
    });

    it('does nothing on Escape, or on a press, while it is closed', async () => {
      const { root } = await render(STAFF);
      const elsewhere = found<HTMLElement>(root, 'a.brand');
      elsewhere.focus();

      escape();
      press(document.body);

      expect(document.activeElement).toBe(elsewhere);
    });

    it('closes when the person moves to another page', async () => {
      const { root, router, settle } = await render(HR, '/admin');
      card(root).click();
      settle();

      await router.navigateByUrl('/admin/cycles');
      settle();

      expect(panel(root).hidden).toBe(true);
    });

    it('signs out through the session service from the panel, and closes', async () => {
      const { root, settle, signOut } = await render(STAFF);
      card(root).click();
      settle();

      entry(panel(root), 'Sign out')?.click();
      settle();

      expect(signOut).toHaveBeenCalledTimes(1);
      expect(panel(root).hidden).toBe(true);
    });

    it('signs out at once from the icon button beside the card, which is named', async () => {
      const { root, signOut } = await render(STAFF);

      found<HTMLButtonElement>(
        root,
        'button.out[aria-label="Sign out"]',
      ).click();

      expect(signOut).toHaveBeenCalledTimes(1);
    });

    it('tells the person plainly that they are still signed in when the server cannot be reached', async () => {
      const { root, fixture, signOut } = await render(STAFF);
      signOut.mockReturnValue(Promise.reject(new Error('offline')));

      found<HTMLButtonElement>(root, 'button.out').click();
      await fixture.whenStable();

      expect(TestBed.inject(ToastService).toasts()).toEqual([
        expect.objectContaining({
          kind: 'failure',
          text: 'Orbit 360 could not be reached, so you are still signed in. Try signing out again.',
        }),
      ]);
    });

    it('offers Change password as a link to the one step, current while the person is there, and closes when chosen', async () => {
      const { root, settle } = await render(STAFF, '/change-password');
      card(root).click();
      settle();
      const link = entry(panel(root), 'Change password');

      expect(link?.getAttribute('href')).toBe('/change-password');
      expect(link?.getAttribute('aria-current')).toBe('page');

      link?.click();
      settle();
      expect(panel(root).hidden).toBe(true);
    });
  });

  describe('while the password is temporary', () => {
    it('shows no destination, no navigation region and no heading over one', async () => {
      const { root } = await render(HELD, '/change-password');

      expect(root.querySelectorAll('nav, .group-label')).toHaveLength(0);
      expect(found(root, 'a.brand').getAttribute('href')).toBe(
        '/change-password',
      );
    });

    it('still names the person and offers Sign out, and nothing else', async () => {
      const { root } = await render(HELD, '/change-password');

      expect(texts(panel(root), '.who b')).toEqual(['Koh Jun Wei']);
      expect(texts(panel(root), 'a, button')).toEqual(['Sign out']);
    });
  });
});
