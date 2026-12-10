import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SignedInPerson } from '@orbit360/contract';
import { FooterComponent } from './footer.component';
import {
  HELD,
  HR,
  STAFF,
  entry,
  found,
  renderPart,
  texts,
} from './shell.testing';
import { SUPPORT_CONTACT } from './support-contact';

async function render(
  user: SignedInPerson | null = STAFF,
  contact?: string | null,
  url?: string,
) {
  if (contact !== undefined) {
    TestBed.configureTestingModule({
      providers: [{ provide: SUPPORT_CONTACT, useValue: signal(contact) }],
    });
  }
  return renderPart(FooterComponent, user, url);
}

const headings = (root: HTMLElement) => texts(root, 'h2');
const links = (root: HTMLElement, heading: string) => {
  const group = Array.from(root.querySelectorAll('.group')).find(
    (element) => element.querySelector('h2')?.textContent?.trim() === heading,
  );
  return group ? texts(group, 'li') : [];
};

describe('FooterComponent', () => {
  describe('the link groups', () => {
    it('shows a member of staff Your feedback and Account, and nothing for administrators', async () => {
      const { root } = await render(STAFF);

      expect(headings(root)).toEqual(['Your feedback', 'Account']);
      expect(links(root, 'Your feedback')).toEqual(['My feedback']);
      expect(links(root, 'Account')).toEqual(['Change password', 'Sign out']);
      expect(root.textContent).not.toMatch(/Dashboard|Cycles|People/);
    });

    it('shows an administrator Administration first, with the pages of the rail', async () => {
      const { root } = await render(HR, null, '/admin');

      expect(headings(root)).toEqual([
        'Administration',
        'Your feedback',
        'Account',
      ]);
      expect(links(root, 'Administration')).toEqual([
        'Dashboard',
        'Surveys',
        'Cycles',
        'Reports',
        'Report templates',
        'People',
        'Organisation',
      ]);
      expect(found(root, 'a[aria-current="page"]').textContent?.trim()).toBe(
        'Dashboard',
      );
    });

    it('shows a person signed out no link groups, only the logo and the notice', async () => {
      const { root } = await render(null);

      expect(headings(root)).toEqual([]);
      expect(root.querySelector('nav')).toBeNull();
      expect(root.textContent).toContain(
        'Orbit 360, a demonstration. All data is invented.',
      );
    });

    it('offers a person held at the change-password step only their account', async () => {
      const { root } = await render(HELD, null, '/change-password');

      expect(headings(root)).toEqual(['Account']);
      expect(found(root, 'a[aria-current="page"]').textContent?.trim()).toBe(
        'Change password',
      );
    });

    it('signs the person out from the Account group', async () => {
      const { root, signOut } = await render(STAFF);

      entry(root, 'Sign out')?.click();

      expect(signOut).toHaveBeenCalledOnce();
    });
  });

  describe('the bottom row', () => {
    it('shows the product’s own mark and the notice that this is a demonstration', async () => {
      const { root } = await render(STAFF);

      const logos = Array.from(root.querySelectorAll('.bottom img'));
      expect(logos.map((logo) => logo.getAttribute('src'))).toEqual([
        'favicon.svg',
      ]);
      expect(logos.map((logo) => logo.getAttribute('alt'))).toEqual([
        'Orbit 360',
      ]);
      expect(texts(root, '.copy')).toEqual([
        'Orbit 360, a demonstration. All data is invented.',
      ]);
    });
  });

  describe('the support contact', () => {
    it('holds no address, number or named contact by default', async () => {
      const { root } = await render(STAFF);

      expect(root.textContent).not.toMatch(/Help|@|mailto|HR/);
    });

    it('adds a configured contact to the Account group, as a link to its address', async () => {
      const { root } = await render(
        STAFF,
        'the HR service desk, help@example.org',
      );

      expect(links(root, 'Account')).toContain(
        'Help: the HR service desk, help@example.org',
      );
      expect(found(root, 'a.help').getAttribute('href')).toBe(
        'mailto:help@example.org',
      );
    });

    it('shows a contact with no e-mail address as text, not a link', async () => {
      const { root } = await render(STAFF, 'extension 5550');

      expect(texts(root, '.help')).toEqual(['Help: extension 5550']);
      expect(root.querySelector('a.help')).toBeNull();
    });

    it('treats a contact of spaces alone as no contact', async () => {
      const { root } = await render(STAFF, '   ');

      expect(root.querySelector('.help')).toBeNull();
    });

    it('shows a contact that looks like markup as the text it is', async () => {
      const { root } = await render(
        STAFF,
        '<img src=x onerror=alert(1)><b>HR</b>',
      );

      expect(root.querySelector('.help img, .help b')).toBeNull();
      expect(root.textContent).toContain(
        '<img src=x onerror=alert(1)><b>HR</b>',
      );
    });

    it('follows the contact when it is configured after the page is shown', async () => {
      const contact = signal<string | null>(null);
      TestBed.configureTestingModule({
        providers: [{ provide: SUPPORT_CONTACT, useValue: contact }],
      });
      const { root, settle } = await renderPart(FooterComponent, STAFF);

      contact.set('extension 5550');
      settle();

      expect(root.textContent).toContain('Help: extension 5550');
    });
  });
});
