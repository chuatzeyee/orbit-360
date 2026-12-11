import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SignedInPerson } from '@orbit360/contract';
import { FIXTURE_DOOR } from '../backend/backend.interceptor';
import { clearBackendMode, setBackendMode } from '../backend/backend-mode';
import type { FixtureDoor } from '../fixture/fixture-seam';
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
import { someSettings, words } from '../site/site.testing';
import { SiteSettingsStore } from '../site/site-settings.store';
import { SUPPORT_CONTACT } from './support-contact';

@Component({ selector: 'app-stand-in-tools', template: '<p class="tools">Tools</p>' })
class StandInTools {}

/** The footer of the build that ships, unless a door is given: the unit tests are built with the test-only one. */
async function render(
  user: SignedInPerson | null = STAFF,
  contact?: string | null,
  url?: string,
  door: Partial<FixtureDoor> | null = null,
) {
  TestBed.configureTestingModule({
    providers: [
      { provide: FIXTURE_DOOR, useValue: door },
      ...(contact !== undefined
        ? [{ provide: SUPPORT_CONTACT, useValue: signal(contact) }]
        : []),
    ],
  });
  return renderPart(FooterComponent, user, url);
}

const headings = (root: HTMLElement) => texts(root, '.group h2');
const links = (root: HTMLElement, heading: string) => {
  const group = Array.from(root.querySelectorAll('.group')).find(
    (element) => element.querySelector('h2')?.textContent?.trim() === heading,
  );
  return group ? texts(group, 'li') : [];
};

describe('FooterComponent', () => {
  describe('in an organisation of the platform', () => {
    beforeEach(() => setBackendMode('platform'));
    afterEach(() => clearBackendMode());

    it('leads from inside an organisation to the account’s own pages, at whole addresses in the root place', async () => {
      const { root } = await render(STAFF);

      expect(links(root, 'Account')).toEqual([
        'Your organisations',
        'Invitations',
        'Data protection',
        'Sign out',
      ]);
      const link = Array.from(root.querySelectorAll<HTMLAnchorElement>('.group a')).find(
        (each) => each.textContent?.trim() === 'Your organisations',
      );
      expect(link?.getAttribute('href')).toMatch(/\/organisations$/);
    });

    it('says nothing of a demonstration and offers no reset of one', async () => {
      const { root, settle } = await render(STAFF);
      TestBed.inject(SiteSettingsStore).set(
        someSettings({
          copyrightLine: '',
          termsOfUse: { content: words('Ours.'), updatedAt: null },
        }),
      );
      settle();

      expect(root.textContent).not.toMatch(/demonstration|invented/i);
      expect(root.querySelector('.reset, app-dialog')).toBeNull();
      expect(texts(root, '.policies a')).toEqual([
        'Privacy policy',
        'Terms of use',
        'Orbit privacy',
        'Orbit terms',
      ]);
    });

    it('links to a policy of the organisation only once it has been written', async () => {
      const { root, settle } = await render(STAFF);
      expect(texts(root, '.policies a')).toEqual([
        'Orbit privacy',
        'Orbit terms',
      ]);

      // The privacy policy is written; the terms of use are not.
      TestBed.inject(SiteSettingsStore).set(someSettings());
      settle();

      expect(texts(root, '.policies a')).toEqual([
        'Privacy policy',
        'Orbit privacy',
        'Orbit terms',
      ]);
    });

    it('shows the organisation’s own copyright statement, as text', async () => {
      const { root, settle } = await render(STAFF);
      TestBed.inject(SiteSettingsStore).set(
        someSettings({ copyrightLine: 'Copyright 2026 <b>Northgate</b> Works' }),
      );
      settle();

      expect(root.querySelector('.rights')?.textContent).toBe(
        'Copyright 2026 <b>Northgate</b> Works',
      );
      expect(root.querySelector('.rights b')).toBeNull();
      expect(texts(root, '.lines p')).toEqual([
        'Copyright 2026 <b>Northgate</b> Works',
        'Orbit, an open source 360 peer review platform',
      ]);
    });

    it('shows no line for an empty statement, nor any before the settings have been read', async () => {
      const { root, settle } = await render(STAFF);
      expect(root.querySelector('.rights')).toBeNull();
      TestBed.inject(SiteSettingsStore).set(
        someSettings({ copyrightLine: '  ' }),
      );
      settle();
      expect(root.querySelector('.rights')).toBeNull();
    });
  });

  describe('signed out', () => {
    it('speaks as Orbit alone whatever the settings hold: no organisation’s copyright, no policy of one, Orbit’s two documents only', async () => {
      const { root, settle } = await render(null);
      TestBed.inject(SiteSettingsStore).set(
        someSettings({ copyrightLine: 'Copyright 2026 Northgate Works' }),
      );
      settle();

      expect(root.textContent).not.toMatch(/demonstration|invented|copyright/i);
      expect(root.querySelector('.reset, app-dialog')).toBeNull();
      expect(
        Array.from(root.querySelectorAll('.policies a'), (link) => [
          link.textContent?.trim(),
          link.getAttribute('href'),
        ]),
      ).toEqual([
        ['Orbit privacy', '/platform/privacy'],
        ['Orbit terms', '/platform/terms'],
      ]);
    });
  });

  describe('the test-only build', () => {
    it('draws whatever its door gives in the bottom row, and links to both policies written or not', async () => {
      const { root } = await render(STAFF, undefined, undefined, {
        footerTools: StandInTools,
      });

      expect(texts(root, '.bottom .tools')).toEqual(['Tools']);
      expect(texts(root, '.policies a')).toEqual([
        'Privacy policy',
        'Terms of use',
        'Orbit privacy',
        'Orbit terms',
      ]);
    });

    it('draws nothing of the kind in the build that ships', async () => {
      const { root } = await render(STAFF);

      expect(root.querySelector('.bottom .tools')).toBeNull();
    });
  });

  describe('the link groups', () => {
    it('shows a member of staff Your feedback and Account, and nothing for administrators', async () => {
      const { root } = await render(STAFF);

      expect(headings(root)).toEqual(['Your feedback', 'Account']);
      expect(links(root, 'Your feedback')).toEqual(['My feedback']);
      expect(links(root, 'Account')).toEqual(['Data protection', 'Sign out']);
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
      expect(root.textContent).toContain('Orbit, an open source 360 peer review platform');
      expect(root.textContent).not.toMatch(/demonstration|invented/i);
    });

    it('offers a person held at the change-password step only their account', async () => {
      const { root } = await render(HELD, null, '/change-password');

      expect(headings(root)).toEqual(['Account']);
      expect(links(root, 'Account')).toEqual(['Sign out']);
    });

    it('signs the person out from the Account group', async () => {
      const { root, signOut } = await render(STAFF);

      entry(root, 'Sign out')?.click();

      expect(signOut).toHaveBeenCalledOnce();
    });
  });

  describe('the bottom row', () => {
    it('shows the product’s own mark and what the product is, and nothing else', async () => {
      const { root } = await render(STAFF);

      const logos = Array.from(root.querySelectorAll('.bottom img'));
      expect(logos.map((logo) => logo.getAttribute('src'))).toEqual([
        'favicon.svg',
      ]);
      expect(logos.map((logo) => logo.getAttribute('alt'))).toEqual([
        'Orbit',
      ]);
      expect(texts(root, '.copy')).toEqual([
        'Orbit, an open source 360 peer review platform',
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
