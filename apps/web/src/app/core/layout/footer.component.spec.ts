import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SignedInPerson } from '@orbit360/contract';
import { of, throwError } from 'rxjs';
import { ToastService } from '../../shared/services/toast.service';
import { ApiClientService } from '../api/api-client.service';
import { FRESH_LOAD } from '../auth';
import { clearBackendMode, setBackendMode } from '../backend/backend-mode';
import { DemoKeeping } from '../backend/demo-keeping';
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
import { FrontDoor, GOOGLE_OFFERED } from '../site/front-door';
import { SiteSettingsStore } from '../site/site-settings.store';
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

const headings = (root: HTMLElement) => texts(root, '.group h2');
const links = (root: HTMLElement, heading: string) => {
  const group = Array.from(root.querySelectorAll('.group')).find(
    (element) => element.querySelector('h2')?.textContent?.trim() === heading,
  );
  return group ? texts(group, 'li') : [];
};

describe('FooterComponent', () => {
  describe('on the platform', () => {
    beforeEach(() => setBackendMode('platform'));
    afterEach(() => clearBackendMode());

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

    it('links to a policy of the workspace only once it has been written', async () => {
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

    it('shows Orbit’s own two documents alone to an account that is in no workspace yet', async () => {
      const { root } = await render(null);

      expect(texts(root, '.policies a')).toEqual([
        'Orbit privacy',
        'Orbit terms',
      ]);
    });
  });

  describe('signed out on a build that offers Google sign-in', () => {
    it('speaks as Orbit alone: no invented company, no demonstration line, no reset, Orbit’s two documents only', async () => {
      TestBed.configureTestingModule({
        providers: [{ provide: GOOGLE_OFFERED, useValue: true }],
      });
      const { root, settle } = await render(null);
      TestBed.inject(SiteSettingsStore).set(
        someSettings({ copyrightLine: 'Copyright 2026 an invented company' }),
      );
      settle();

      expect(root.textContent).not.toMatch(/demonstration|invented|copyright/i);
      expect(root.querySelector('.reset, app-dialog')).toBeNull();
      expect(texts(root, '.policies a')).toEqual([
        'Orbit privacy',
        'Orbit terms',
      ]);

      // Once the demonstration is asked for, it says what it is.
      TestBed.inject(FrontDoor).demonstrationChosen.set(true);
      settle();
      expect(root.textContent).toContain('Demonstration mode');
      expect(root.textContent).toContain('Copyright 2026 an invented company');
      expect(root.querySelector('.reset')).not.toBeNull();
    });
  });

  describe('the link groups', () => {
    it('shows a member of staff Your feedback and Account, and nothing for administrators', async () => {
      const { root } = await render(STAFF);

      expect(headings(root)).toEqual(['Your feedback', 'Account']);
      expect(links(root, 'Your feedback')).toEqual(['My feedback']);
      expect(links(root, 'Account')).toEqual(['Sign out']);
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
      expect(root.textContent).toContain('Demonstration mode. Every person and every figure here is invented.');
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
    it('shows the product’s own mark, what the product is, and that the demonstration’s data is invented', async () => {
      const { root } = await render(STAFF);

      const logos = Array.from(root.querySelectorAll('.bottom img'));
      expect(logos.map((logo) => logo.getAttribute('src'))).toEqual([
        'favicon.svg',
      ]);
      expect(logos.map((logo) => logo.getAttribute('alt'))).toEqual([
        'Orbit',
      ]);
      expect(texts(root, '.copy')).toEqual(['Orbit, an open source 360 peer review platform', 'Demonstration mode. Every person and every figure here is invented.']);
      expect(texts(root, '.copy.demo')).toEqual(['Demonstration mode. Every person and every figure here is invented.']);
      expect(texts(root, '.copy')[0]).not.toMatch(/demonstration/i);
    });
  });

  describe('what the browser keeps', () => {
    const notices = (root: HTMLElement) => texts(root, '.unkept');

    it('says nothing while the browser keeps the demonstration between visits', async () => {
      const { root } = await render(STAFF);

      expect(notices(root)).toEqual([]);
    });

    it('says that changes last only as long as the tab when the browser keeps nothing between visits', async () => {
      const { root, settle } = await render(STAFF);
      TestBed.inject(DemoKeeping).lasting.set('TAB');
      settle();

      expect(notices(root)).toEqual([
        'This browser is not keeping the demonstration between visits. What you change lasts until this tab is closed.',
      ]);
      expect(found(root, '.unkept').getAttribute('role')).toBe('status');
    });

    it('says that changes are lost on signing out where nothing at all can be kept', async () => {
      const { root, settle } = await render(null);
      TestBed.inject(DemoKeeping).lasting.set('NONE');
      settle();

      expect(notices(root)).toEqual([
        'This browser is not keeping the demonstration. What you change is lost when you sign out or load the page again.',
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

  describe('resetting the demonstration', () => {
    async function withReset(answer = of(null) as ReturnType<typeof of>) {
      // The unit runner's document does not open a dialog: stood in as the platform does it.
      HTMLDialogElement.prototype.showModal = function (
        this: HTMLDialogElement,
      ) {
        this.setAttribute('open', '');
      };
      HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
      };
      const post = vi.fn(() => answer);
      const freshLoad = vi.fn();
      const fail = vi.fn();
      TestBed.configureTestingModule({
        providers: [
          { provide: ApiClientService, useValue: { post } },
          { provide: FRESH_LOAD, useValue: freshLoad },
          { provide: ToastService, useValue: { fail } },
        ],
      });
      const rendered = await render(null);
      const press = (words: string) => {
        entry(rendered.root, words)?.click();
        rendered.settle();
      };
      return { ...rendered, post, freshLoad, fail, press };
    }

    it('offers the control to a person signed out too, and sends nothing until it is confirmed', async () => {
      const { root, post, press } = await withReset();

      press('Reset the demonstration');

      expect(post).not.toHaveBeenCalled();
      expect(found(root, 'dialog').textContent).toContain(
        'What you changed in this browser is discarded.',
      );
    });

    it('restores the seed when confirmed, then loads the sign-in page afresh', async () => {
      const { post, freshLoad, press } = await withReset();

      press('Reset the demonstration');
      press('Reset');

      expect(post).toHaveBeenCalledWith('/demo/reset', null);
      expect(freshLoad).toHaveBeenCalledWith('/sign-in');
    });

    it('says so when the reset fails, and loads nothing', async () => {
      const { freshLoad, fail, press } = await withReset(
        throwError(() => new Error('no answer')),
      );

      press('Reset the demonstration');
      press('Reset');

      expect(freshLoad).not.toHaveBeenCalled();
      expect(fail).toHaveBeenCalledOnce();
    });
  });

  describe('the copyright statement and the policies', () => {
    const policies = (root: HTMLElement) =>
      Array.from(root.querySelectorAll('.policies a'), (link) => [
        link.textContent?.trim(),
        link.getAttribute('href'),
      ]);

    it('links to the workspace’s two policies and to Orbit’s own, for a person signed out and for one signed in', async () => {
      const expected = [
        ['Privacy policy', '/privacy'],
        ['Terms of use', '/terms'],
        ['Orbit privacy', '/platform/privacy'],
        ['Orbit terms', '/platform/terms'],
      ];
      expect(policies((await render(null)).root)).toEqual(expected);
      TestBed.resetTestingModule();
      expect(policies((await render(STAFF)).root)).toEqual(expected);
    });

    it('shows no copyright statement until the settings have been read', async () => {
      const { root } = await render(null);
      expect(root.querySelector('.rights')).toBeNull();
    });

    it('shows the statement of the site settings as text, above the demonstration notice', async () => {
      const { root, settle } = await render(null);
      TestBed.inject(SiteSettingsStore).set(
        someSettings({
          copyrightLine: 'Copyright 2026 <b>Larkfield</b> Works',
        }),
      );
      settle();
      expect(root.querySelector('.rights')?.textContent).toBe(
        'Copyright 2026 <b>Larkfield</b> Works',
      );
      expect(root.querySelector('.rights b')).toBeNull();
      expect(texts(root, '.lines p')).toEqual([
        'Copyright 2026 <b>Larkfield</b> Works',
        'Orbit, an open source 360 peer review platform',
        'Demonstration mode. Every person and every figure here is invented.',
      ]);
    });

    it('shows no line for an empty statement, and keeps the links', async () => {
      const { root, settle } = await render(null);
      TestBed.inject(SiteSettingsStore).set(
        someSettings({ copyrightLine: '  ' }),
      );
      settle();
      expect(root.querySelector('.rights')).toBeNull();
      expect(policies(root)).toHaveLength(4);
    });
  });
});
