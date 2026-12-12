import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import {
  FREE_SERVICE_LIMITS,
  type ServiceLimits,
  type SignedInPerson,
} from '@orbit360/contract';
import { SUPPORT_CONTACT } from '../../layout/support-contact';
import { SiteSettingsStore } from '../../site/site-settings.store';
import { someSettings } from '../../site/site.testing';
import type { AuthProvider } from '../auth-provider';
import { GoogleAuthProvider } from '../google/google-auth.provider';
import { SessionService } from '../session.service';
import { aPerson } from '../session.testing';
import type { PlatformConfig } from '../../backend/platform-config';
import { HERE } from '../../tenant/here';
import {
  ARRIVAL,
  GOOGLE_SIGN_IN_STARTER,
  PLATFORM_CONFIG_LOADER,
  SERVICE_STATUS_READER,
} from './sign-in-choices.component';
import { NEUE_ENGINE } from '../../../features/reports/neue-view/engine/engine.token';
import { ReelEngine } from '../../../features/reports/neue-view/engine/reel-engine';
import { DEFAULT_TOKENS } from '../../../features/reports/neue-view/engine/tokens';
import { SignInPage } from './sign-in.page';

const PLATFORM: PlatformConfig = {
  supabaseUrl: 'https://project.example',
  publishableKey: 'key-for-anyone',
  googleEnabled: true,
};

/** Google, as the session names it in the build that ships: the page then draws the ways in itself. */
const GOOGLE = Object.create(GoogleAuthProvider.prototype) as AuthProvider;

// Whatever another provider draws: the page frames it without knowing what it holds.
@Component({
  selector: 'app-stand-in-form',
  template:
    '<form><label>Name<input name="first" /></label><button type="submit">Sign in</button></form>',
})
class StandInForm {
  readonly busy = signal(false);
  submit(): void {
    return;
  }
}
const OTHER = { signInForm: StandInForm } as Partial<AuthProvider>;

async function render({
  provider = GOOGLE as Partial<AuthProvider> | null,
  contact = null as string | null,
  returnTo = undefined as string | undefined,
  // The build's platform configuration: as shipped, Google sign-in is not yet offered.
  config = { ...PLATFORM, googleEnabled: false } as PlatformConfig | null,
  preview = false,
  limits = null as ServiceLimits | null,
  // Whether Orbit sent the tab on from another site, and the place the page is in:
  // an organisation's address, where the page is the plain sheet, unless a test
  // stands at Orbit's own.
  arrived = false,
  placeSlug = 'an-organisation' as string | null,
} = {}) {
  const readStatus = vi.fn(async () => ({ preview, limits }));
  const start = vi.fn(async (_goingTo: string) => true);
  const person = signal<SignedInPerson | null>(null);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', children: [] }]),
      // The unit runner has no product style sheet to read the motion tokens from: the engine is given their defaults.
      {
        provide: NEUE_ENGINE,
        useValue: (stage: HTMLElement, chrome: () => HTMLElement | null) =>
          new ReelEngine(stage, chrome, DEFAULT_TOKENS),
      },
      {
        provide: SessionService,
        useValue: { person, provider: signal(provider) },
      },
      { provide: SUPPORT_CONTACT, useValue: signal(contact) },
      { provide: PLATFORM_CONFIG_LOADER, useValue: async () => config },
      { provide: SERVICE_STATUS_READER, useValue: readStatus },
      { provide: GOOGLE_SIGN_IN_STARTER, useValue: start },
      { provide: ARRIVAL, useValue: () => arrived },
      {
        provide: HERE,
        useValue: {
          place: { slug: placeSlug, routerBase: '/' },
          form: { kind: 'path' },
          addressOf: (_slug: string | null, path: string) => path,
        },
      },
    ],
  });
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigateByUrl');
  const fixture = TestBed.createComponent(SignInPage);
  fixture.componentRef.setInput('returnTo', returnTo);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await new Promise((done) => setTimeout(done));
    fixture.detectChanges();
    await fixture.whenStable();
  };
  await settle();
  const press = async (name: string) => {
    Array.from(page.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === name)
      ?.click();
    await settle();
  };
  return {
    fixture,
    page,
    navigate,
    press,
    readStatus,
    start,
    settle,
    /** The provider's form has signed this person in. */
    async signIn(who: SignedInPerson) {
      person.set(who);
      fixture.detectChanges();
      await fixture.whenStable();
    },
  };
}

/** The unit runner's document has no observer of what is in the window; the page defers a part of itself on one. */
class NoObserver {
  observe(): void {
    return;
  }
  unobserve(): void {
    return;
  }
  disconnect(): void {
    return;
  }
}

const TITLE = '360 peer review for your organisation';

describe('SignInPage, the front door', () => {
  beforeEach(() => vi.stubGlobal('IntersectionObserver', NoObserver));
  afterEach(() => {
    document.body.replaceChildren();
    sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  describe('at Orbit’s own address', () => {
    it('is the whole account of the product, with the ways in at its top and again at its end', async () => {
      const { page } = await render({ placeSlug: null, config: PLATFORM });

      expect(page.querySelector('.lp-hero')).not.toBeNull();
      expect(page.querySelector('app-lp-door')).toBeNull();
      expect(page.querySelectorAll('h1')).toHaveLength(1);
      expect(page.querySelector('h1')?.textContent?.trim()).toBe(
        'Feedback, all the way round',
      );
      for (const place of ['.lp-hero', '.lp-closing']) {
        const buttons = Array.from(
          page.querySelectorAll(`${place} .lp-ways button`),
          (button) => button.textContent?.trim(),
        );
        // Somebody with no organisation yet is who the page speaks to: registering leads, and is the filled button.
        expect(buttons, place).toEqual([
          'Register an organisation',
          'Continue with Google',
        ]);
        expect(
          page
            .querySelector(`${place} .lp-ways .btn.primary`)
            ?.textContent?.trim(),
          place,
        ).toBe('Register an organisation');
      }
    });

    it('keeps both ways in on the bar that follows the reader, each leaving for Google with where to go next', async () => {
      const { page, start, settle } = await render({
        placeSlug: null,
        config: PLATFORM,
        returnTo: '/reports',
      });

      page.querySelector<HTMLButtonElement>('[data-act="bar-register"]')?.click();
      await settle();
      expect(start).toHaveBeenLastCalledWith('/register');
      expect(
        page
          .querySelector('[data-act="bar-register"]')
          ?.getAttribute('aria-label'),
      ).toBe('Register an organisation');
      expect(
        page.querySelector('[data-act="bar-sign-in"]')?.textContent?.trim(),
      ).toBe('Sign in');
    });

    it('asks the platform once however many times the ways in are drawn, and shows its ceilings once, further down', async () => {
      const { page, readStatus } = await render({
        placeSlug: null,
        config: PLATFORM,
        limits: { ...FREE_SERVICE_LIMITS, people: 75 },
      });

      expect(readStatus).toHaveBeenCalledTimes(1);
      const tables = page.querySelectorAll('app-service-limits table');
      expect(tables).toHaveLength(1);
      expect(tables[0].closest('.lp-why')).not.toBeNull();
      expect(tables[0].querySelector('td')?.textContent?.trim()).toBe('75');
    });

    it('registers from either place with the registration page as where to go next', async () => {
      const { page, start, settle } = await render({
        placeSlug: null,
        config: PLATFORM,
        returnTo: '/reports',
      });

      page
        .querySelector<HTMLButtonElement>('.lp-closing .btn.primary')
        ?.click();
      await settle();

      expect(start).toHaveBeenCalledWith('/register');
    });

    it('says that Google sign-in is not open yet where the build does not offer it, and draws no button that could not work', async () => {
      const { page } = await render({ placeSlug: null });

      expect(page.querySelector('.lp-hero')?.textContent).toContain(
        'Google sign-in is not open yet',
      );
      expect(page.querySelectorAll('.lp-ways button')).toHaveLength(0);
    });

    it('sets another provider’s form on a sheet in the hero, once', async () => {
      const { page } = await render({ placeSlug: null, provider: OTHER });

      expect(page.querySelectorAll('app-stand-in-form')).toHaveLength(1);
      expect(
        page.querySelector('.lp-hero .lp-ways--sheet app-stand-in-form'),
      ).not.toBeNull();
    });

    it('is the plain sheet for somebody Orbit sent on from another site, with one line that this is a second step', async () => {
      const { page } = await render({
        placeSlug: null,
        arrived: true,
        config: PLATFORM,
      });

      expect(page.querySelector('.lp-hero')).toBeNull();
      expect(page.querySelector('app-lp-door')).not.toBeNull();
      expect(page.textContent).toContain('Sign in once more to carry on');
    });
  });

  const controls = (page: HTMLElement) =>
    Array.from(page.querySelectorAll('button, a'), (control) =>
      control.textContent?.trim(),
    );

  describe('the composition', () => {
    it('draws the sheet round the ways in, with the help line and the small print', async () => {
      const { page } = await render({
        contact: 'the HR service desk',
        config: PLATFORM,
      });

      expect(page.querySelector('app-lp-door')).not.toBeNull();
      expect(page.querySelector('.lp-bar')).toBeNull();
      expect(page.querySelectorAll('h1')).toHaveLength(1);
      expect(page.querySelector('h1')?.textContent?.trim()).toBe(TITLE);
      // What Orbit is stands by the title; a member's own way in leads here.
      expect(controls(page)).toEqual([
        'What Orbit is',
        'Continue with Google',
        'Register an organisation',
        'Orbit privacy',
        'Orbit terms',
      ]);
      expect(
        page.querySelector('.lp-door .btn.primary')?.textContent?.trim(),
      ).toBe('Continue with Google');
      expect(page.textContent).toContain(
        'For help, contact the HR service desk.',
      );
      expect(page.textContent).toContain(
        'Answers from peers and direct reports are shown only as a group, never from fewer than three people',
      );
    });
  });

  describe('what the page holds', () => {
    it('says what Orbit is, as the one heading of its level, and names no organisation whatever the settings hold', async () => {
      const { page, settle } = await render();
      TestBed.inject(SiteSettingsStore).set(someSettings());
      await settle();

      const headings = page.querySelectorAll('h1');
      expect(headings).toHaveLength(1);
      expect(headings[0].textContent?.trim()).toBe(TITLE);
      expect(page.querySelector('.lp-door .lp-lede')).toBeNull();
      expect(page.querySelector('app-company-mark')).toBeNull();
      expect(page.textContent).not.toContain(someSettings().companyName);
    });

    it('holds nothing invented: no person to choose, no demonstration, no way in that is not real', async () => {
      const { page } = await render({ config: PLATFORM });

      expect(page.textContent).not.toMatch(
        /demonstration|invented|choose a person|try the/i,
      );
      expect(page.querySelectorAll('form')).toHaveLength(0);
    });

    it('says what the free service allows, from this build’s own figures until the platform is asked', async () => {
      const { page, readStatus } = await render();

      const table = page.querySelector('app-service-limits table');
      expect(table?.querySelector('caption')?.textContent?.trim()).toBe(
        'What the free service allows',
      );
      const rows = Array.from(table?.querySelectorAll('tr') ?? [], (row) =>
        Array.from(row.children, (cell) => cell.textContent?.trim()),
      );
      expect(rows).toEqual([
        ['People in an organisation', '50'],
        ['Entries in the organisation list', '60'],
        ['Surveys', '6'],
        ['Cycles', '8, with 2 open at once'],
        ['Reviewees in a cycle', '40'],
        ['Assignments in a cycle', '400'],
        ['Data of an organisation', '8 MB'],
        ['Organisations for one account', '2, and 3 registered in 30 days'],
        ['Organisations on the whole service', '80, with 10 new a day'],
        ['Registration stops when the whole service holds', '350 MB'],
        ['Restoring lost data', 'Not possible'],
      ]);
      expect(readStatus).not.toHaveBeenCalled();
    });

    it('shows the platform’s own ceilings once it has been asked', async () => {
      const { page } = await render({
        config: PLATFORM,
        limits: { ...FREE_SERVICE_LIMITS, people: 75 },
      });

      expect(
        page.querySelector('app-service-limits td')?.textContent?.trim(),
      ).toBe('75');
    });

    it('says how answers are combined, in the product’s fixed sentence, as the small print of the sheet', async () => {
      const { page } = await render();

      expect(page.querySelector('.lp-door__note')?.textContent?.trim()).toBe(
        'Answers from peers and direct reports are shown only as a group, never from fewer than three people',
      );
    });

    it('shows no contact where none is configured, and invents none', async () => {
      const { page } = await render({ contact: null });

      expect(page.textContent).not.toMatch(/contact|@|mailto/i);
    });

    it('shows the configured contact, as text', async () => {
      const { page } = await render({
        contact: 'the HR service desk <b>on</b> 6123',
      });

      expect(page.textContent).toContain(
        'For help, contact the HR service desk <b>on</b> 6123.',
      );
      // The contact is text: nothing of it is drawn as markup in the help lines.
      expect(page.querySelector('.help b')).toBeNull();
    });

    it('draws no way in while it is not known how people sign in here', async () => {
      const { page } = await render({ provider: null });

      expect(page.querySelectorAll('form, input, button')).toHaveLength(0);
      expect(page.querySelector('app-sign-in-choices')).toBeNull();
    });
  });

  describe('the ways in', () => {
    it('offers Google and registering an organisation, each a button that stands alone', async () => {
      const { page } = await render({ config: PLATFORM });

      expect(controls(page)).toEqual([
        'What Orbit is',
        'Continue with Google',
        'Register an organisation',
        'Orbit privacy',
        'Orbit terms',
      ]);
      expect(page.querySelector('app-sign-in-choices p:not(.docs)')).toBeNull();
    });

    it('where Orbit sent the tab on from another site, says in one line that this is a second step, and does not offer to register', async () => {
      const { page } = await render({
        config: PLATFORM,
        arrived: true,
        placeSlug: 'holme-mill',
      });

      expect(controls(page)).toEqual([
        'What Orbit is',
        'Continue with Google',
        'Orbit privacy',
        'Orbit terms',
      ]);
      expect(page.querySelector('.once-more')?.textContent).toContain(
        'Sign in once more to open this organisation',
      );
    });

    it('and in the root place it says to carry on', async () => {
      const { page } = await render({ config: PLATFORM, arrived: true, placeSlug: null });

      expect(page.querySelector('.once-more')?.textContent).toContain(
        'Sign in once more to carry on',
      );
      expect(page.textContent).not.toContain('Register an organisation');
    });

    it('says no such thing to anybody who simply opened the page', async () => {
      const { page } = await render({ config: PLATFORM });

      expect(page.querySelector('.once-more')).toBeNull();
    });

    it('registering is the same sign-in, with the registration page as where to go next', async () => {
      const { press, start } = await render({ config: PLATFORM });

      await press('Register an organisation');

      expect(start).toHaveBeenCalledExactlyOnceWith('/register');
    });

    it('says so when the sign-in could not be started, and lets the person try again', async () => {
      const { page, press, start } = await render({ config: PLATFORM });
      start.mockResolvedValueOnce(false);

      await press('Register an organisation');

      expect(
        Array.from(page.querySelectorAll('[role="alert"]'), (alert) =>
          alert.textContent?.trim(),
        ).join(' '),
      ).toContain('Google sign-in is not available just now');
      await press('Register an organisation');
      expect(start).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['Google is not yet offered', { ...PLATFORM, googleEnabled: false }],
      ['the build has no platform configuration', null],
    ])(
      'where %s, says so plainly, draws no button that could not work, and asks the platform nothing',
      async (_what, config) => {
        const { page, readStatus } = await render({ config });

        const status = page.querySelector('[role="status"]');
        expect(status?.querySelector('b')?.textContent?.trim()).toBe(
          'Google sign-in is not open yet',
        );
        expect(status?.textContent?.trim()).toBe(
          'Google sign-in is not open yet',
        );
        expect(controls(page)).toEqual([
        'What Orbit is',
          'Orbit privacy',
          'Orbit terms',
          ]);
        expect(readStatus).not.toHaveBeenCalled();
      },
    );

    it('says that the platform is a preview where it is one', async () => {
      const { page } = await render({ config: PLATFORM, preview: true });

      expect(page.querySelector('[role="note"]')?.textContent).toContain(
        'A preview, not yet proven on a real appraisal, with no restore',
      );
    });

    it('says once why a sign-in with Google came back unfinished', async () => {
      sessionStorage.setItem('orbit.notice', 'google');
      const { page } = await render({ config: PLATFORM });

      expect(page.textContent).toContain('Google did not finish the sign-in');
      expect(sessionStorage.getItem('orbit.notice')).toBeNull();
    });

    it('where the build holds another way of signing in, frames that provider’s form in the place of the ways in', async () => {
      const { page } = await render({ provider: OTHER });

      expect(page.querySelectorAll('app-stand-in-form')).toHaveLength(1);
      expect(page.querySelector('app-sign-in-choices')).toBeNull();
      expect(page.querySelector('h1')?.textContent).toBe(TITLE);
    });
  });

  describe('after signing in', () => {
    it.each([
      ['STAFF', '/survey'],
      ['HR_ADMIN', '/admin'],
    ] as const)(
      'takes a person with the role %s to their own first page, without a reload',
      async (role, first) => {
        const { navigate, signIn } = await render({ provider: OTHER });
        expect(navigate).not.toHaveBeenCalled();

        await signIn(aPerson({ role }));

        expect(navigate).toHaveBeenCalledExactlyOnceWith(first, {
          replaceUrl: true,
        });
      },
    );

    it('takes the person to the address they first opened, with its query', async () => {
      const { navigate, signIn } = await render({
        provider: OTHER,
        returnTo: '/admin/cycles?page=2',
      });

      await signIn(aPerson({ role: 'HR_ADMIN' }));

      expect(navigate).toHaveBeenCalledExactlyOnceWith('/admin/cycles?page=2', {
        replaceUrl: true,
      });
    });

    it.each([
      'https://elsewhere.example/',
      '//elsewhere.example',
      '/\\elsewhere.example',
      '/sign-in',
    ])(
      'ignores the return address %s in favour of the person’s own first page',
      async (returnTo) => {
        const { navigate, signIn } = await render({ provider: OTHER, returnTo });

        await signIn(aPerson());

        expect(navigate).toHaveBeenCalledExactlyOnceWith('/survey', {
          replaceUrl: true,
        });
      },
    );
  });
});
