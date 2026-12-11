import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  Router,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { SignedInPerson, UserRole } from '@orbit360/contract';
import { NEVER } from 'rxjs';
import { appRoutes } from './app.routes';
import { SessionService } from './core/auth';
import { aPerson } from './core/auth/session.testing';
import { standInForMatchMedia } from './core/theme/match-media.stand-in';
import { ReportsApi } from './features/reports/data/reports.api';
import { standInForResizeObserver } from './shared/components/toast-container/resize-observer.stand-in';

async function open(url: string, person: SignedInPerson | null) {
  standInForMatchMedia();
  standInForResizeObserver();
  TestBed.configureTestingModule({
    providers: [
      provideRouter(appRoutes, withComponentInputBinding()),
      {
        provide: SessionService,
        useValue: {
          person: signal(person),
          whenKnown: () => Promise.resolve(person),
          ended: signal(false),
          restored: NEVER,
          signOut: () => Promise.resolve(),
        },
      },
      {
        provide: ReportsApi,
        useValue: { mine: () => NEVER, team: () => NEVER, report: () => NEVER },
      },
    ],
  });
  const harness = await RouterTestingHarness.create(url);
  const page = harness.routeNativeElement as HTMLElement;
  return {
    heading: () => page.querySelector('main h1')?.textContent?.trim(),
    url: () => TestBed.inject(Router).url,
    page,
  };
}

const as = (role: UserRole) => aPerson({ role });

describe('app routes', () => {
  afterEach(() => localStorage.clear());

  it('shows the not-found page at an unknown address, which it keeps', async () => {
    const shown = await open('/no-such-page', as('STAFF'));

    expect(shown.heading()).toBe('Page not found');
    expect(shown.url()).toBe('/no-such-page');
  });

  it('shows the not-found page to a person who is not signed in, rather than another page', async () => {
    const shown = await open('/no-such-page', null);

    expect(shown.heading()).toBe('Page not found');
  });

  it.each<UserRole>(['HR_ADMIN', 'SUPER_ADMIN'])(
    'shows %s an unknown administration address as not found, not as no access',
    async (role) => {
      const shown = await open('/admin/no-such-page', as(role));

      expect(shown.heading()).toBe('Page not found');
    },
  );

  it('marks no navigation item current on the not-found page, whatever the address begins with', async () => {
    const shown = await open('/admin/reports/a/b/c', as('HR_ADMIN'));

    expect(shown.heading()).toBe('Page not found');
    expect(shown.page.querySelectorAll('[aria-current="page"]')).toHaveLength(
      0,
    );
  });

  it('still tells a member of staff that an administration address is not theirs', async () => {
    const shown = await open('/admin/no-such-page', as('STAFF'));

    expect(shown.heading()).toBe('You do not have access to this page.');
  });

  it.each([
    ['/reports', 'My reports'],
    ['/reports/team', 'Team reports'],
  ])('opens %s for any signed-in person', async (url, heading) => {
    const shown = await open(url, as('STAFF'));

    expect(shown.page.querySelector('app-reader-reports-page')).not.toBeNull();
    expect(shown.page.querySelector('app-page-header')?.textContent).toContain(
      heading,
    );
  });

  it('opens a report read from either list by its address', async () => {
    const mine = await open('/reports/c-1/u-1', as('STAFF'));
    expect(mine.page.querySelector('app-reader-report-page')).not.toBeNull();
    expect(mine.url()).toBe('/reports/c-1/u-1');
  });

  it("takes someone else's report under My reports to Team reports", async () => {
    const shown = await open('/reports/c-1/u-2', as('MANAGER'));

    expect(shown.url()).toBe('/reports/team/c-1/u-2');
    expect(shown.page.querySelector('app-reader-report-page')).not.toBeNull();
  });

  it("takes the reader's own report under Team reports to My reports", async () => {
    const shown = await open('/reports/team/c-1/u-1', as('MANAGER'));

    expect(shown.url()).toBe('/reports/c-1/u-1');
  });

  it('shows /reports/team/<one segment> as not found, not as a cycle called "team"', async () => {
    const shown = await open('/reports/team/nothing-here', as('STAFF'));

    expect(shown.heading()).toBe('Page not found');
    expect(shown.page.querySelector('app-reader-report-page')).toBeNull();
  });

  describe('the policies', () => {
    it.each([
      ['/privacy', 'Privacy policy'],
      ['/terms', 'Terms of use'],
    ])(
      'shows %s to a person who is not signed in, by its address',
      async (url, name) => {
        const shown = await open(url, null);

        expect(shown.heading()).toBe(name);
        expect(shown.url()).toBe(url);
      },
    );

    it('shows a policy to a signed-in person inside their own shell', async () => {
      const shown = await open('/terms', as('STAFF'));

      expect(shown.heading()).toBe('Terms of use');
      expect(shown.page.querySelector('app-rail')).not.toBeNull();
    });
  });

  describe('site settings', () => {
    it('is not an HR administrator’s page: they are told so, at the address they asked for', async () => {
      const shown = await open('/admin/site-settings', as('HR_ADMIN'));

      expect(shown.heading()).not.toBe('Organisation settings');
      expect(shown.url()).toBe('/admin/site-settings');
      expect(shown.page.querySelector('app-site-settings-page')).toBeNull();
    });

    it('is not offered to an HR administrator in the navigation, and is to a super administrator', async () => {
      const links = (page: HTMLElement) =>
        Array.from(page.querySelectorAll('app-rail a'), (link) =>
          link.getAttribute('href'),
        );
      expect(links((await open('/admin', as('HR_ADMIN'))).page)).not.toContain(
        '/admin/site-settings',
      );
      TestBed.resetTestingModule();
      expect(links((await open('/admin', as('SUPER_ADMIN'))).page)).toContain(
        '/admin/site-settings',
      );
    });
  });
});
