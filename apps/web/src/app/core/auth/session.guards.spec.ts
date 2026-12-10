import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { SignedInPerson } from '@orbit360/contract';
import { NoAccessPage } from '../layout/no-access.page';
import { SessionService } from './session.service';
import { aPerson } from './session.testing';
import {
  minimumRole,
  roleAtLeast,
  signedIn,
  signedOutOnly,
  toFirstPage,
  withMinimumRole,
} from './session.guards';

@Component({ template: 'sign-in page' })
class SignInPage {}
@Component({ template: 'a page' })
class APage {}
@Component({ template: 'administration' })
class AdminPage {}

/** A session whose answer the test gives when it chooses, as the server does. */
function setUp() {
  let answer: (person: SignedInPerson | null) => void = () => undefined;
  const known = new Promise<SignedInPerson | null>(
    (resolve) => (answer = resolve),
  );
  const person = signal<SignedInPerson | null>(null);
  const adminLoaded = vi.fn(() => AdminPage);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        {
          path: 'sign-in',
          canActivate: [signedOutOnly],
          component: SignInPage,
        },
        {
          path: '',
          canActivateChild: [signedIn],
          children: [
            { path: 'change-password', component: APage },
            ...withMinimumRole(
              {
                path: 'admin',
                children: [{ path: '**', loadComponent: adminLoaded }],
              },
              'HR_ADMIN',
            ),
            { path: 'survey', component: APage },
            {
              path: '',
              pathMatch: 'full',
              canActivate: [toFirstPage],
              children: [],
            },
          ],
        },
      ]),
      { provide: SessionService, useValue: { whenKnown: () => known, person } },
    ],
  });
  const router = TestBed.inject(Router);
  return {
    router,
    adminLoaded,
    /** The server has answered: this person is signed in, or nobody is. */
    answer: async (who: SignedInPerson | null) => {
      person.set(who);
      answer(who);
      await known;
    },
  };
}

/** Lets everything already queued run, without the session being answered. */
const aMoment = () => new Promise((resolve) => setTimeout(resolve));

describe('roleAtLeast', () => {
  it('orders the four roles, most privileged first', () => {
    expect(roleAtLeast('SUPER_ADMIN', 'HR_ADMIN')).toBe(true);
    expect(roleAtLeast('HR_ADMIN', 'HR_ADMIN')).toBe(true);
    expect(roleAtLeast('MANAGER', 'HR_ADMIN')).toBe(false);
    expect(roleAtLeast('STAFF', 'HR_ADMIN')).toBe(false);
    expect(roleAtLeast('STAFF', 'STAFF')).toBe(true);
    expect(roleAtLeast('HR_ADMIN', 'SUPER_ADMIN')).toBe(false);
  });
});

describe('the route guards', () => {
  describe('while the session is not yet known', () => {
    it('holds a deep link, showing neither the sign-in page nor any other', async () => {
      const { router, adminLoaded } = setUp();

      const navigation = router.navigateByUrl('/admin/cycles?page=2');
      await aMoment();

      expect(router.url).toBe('/');
      expect(router.navigated).toBe(false);
      expect(adminLoaded).not.toHaveBeenCalled();
      void navigation;
    });

    it('then lands an administrator on the address they opened, with its query', async () => {
      const { router, answer } = setUp();

      const navigation = router.navigateByUrl('/admin/cycles?page=2');
      await aMoment();
      await answer(aPerson({ role: 'HR_ADMIN' }));
      await navigation;

      expect(router.url).toBe('/admin/cycles?page=2');
    });

    it('holds a page that asks for no role, and then shows it at the address opened', async () => {
      const { router, answer } = setUp();

      const navigation = router.navigateByUrl('/survey?from=bookmark');
      await aMoment();
      expect(router.navigated).toBe(false);

      await answer(aPerson());
      await navigation;

      expect(router.url).toBe('/survey?from=bookmark');
    });

    it('holds the change-password step, which is not shown to a person who is not signed in', async () => {
      const { router, answer } = setUp();

      const navigation = router.navigateByUrl('/change-password');
      await aMoment();
      expect(router.navigated).toBe(false);

      await answer(null);
      await navigation;

      expect(router.url).toBe('/sign-in?returnTo=%2Fchange-password');
    });

    it('holds the sign-in page as well, so that it does not appear and then go', async () => {
      const { router, answer } = setUp();

      const navigation = router.navigateByUrl('/sign-in');
      await aMoment();
      expect(router.navigated).toBe(false);

      await answer(aPerson());
      await navigation;

      expect(router.url).toBe('/survey');
    });
  });

  describe('for a person who is not signed in', () => {
    it('shows the sign-in page, carrying the address asked for and its query', async () => {
      const { router, answer, adminLoaded } = setUp();
      await answer(null);

      await router.navigateByUrl('/admin/cycles?page=2');

      expect(router.url).toBe('/sign-in?returnTo=%2Fadmin%2Fcycles%3Fpage%3D2');
      expect(adminLoaded).not.toHaveBeenCalled();
    });

    it('carries no return address from the root, which is nobody’s page', async () => {
      const { router, answer } = setUp();
      await answer(null);

      await router.navigateByUrl('/');

      expect(router.url).toBe('/sign-in');
    });

    it('lets the sign-in page be shown', async () => {
      const { router, answer } = setUp();
      await answer(null);

      await router.navigateByUrl('/sign-in?returnTo=%2Fsurvey');

      expect(router.url).toBe('/sign-in?returnTo=%2Fsurvey');
    });
  });

  describe('for a signed-in person', () => {
    it('shows the page asked for', async () => {
      const { router, answer } = setUp();
      await answer(aPerson());

      await router.navigateByUrl('/survey');

      expect(router.url).toBe('/survey');
    });

    it('takes them from the sign-in page to their own first page', async () => {
      const { router, answer } = setUp();
      await answer(aPerson({ role: 'SUPER_ADMIN' }));

      await router.navigateByUrl('/sign-in');

      expect(router.url).toBe('/admin');
    });

    it.each([
      ['STAFF', '/survey'],
      ['MANAGER', '/survey'],
      ['HR_ADMIN', '/admin'],
      ['SUPER_ADMIN', '/admin'],
    ] as const)(
      'takes a person with the role %s from the root to %s',
      async (role, first) => {
        const { router, answer } = setUp();
        await answer(aPerson({ role }));

        await router.navigateByUrl('/');

        expect(router.url).toBe(first);
      },
    );

    it('shows the no-access page in place, and loads none of the page’s code', async () => {
      const { router, answer, adminLoaded } = setUp();
      await answer(aPerson({ role: 'STAFF' }));

      await router.navigateByUrl('/admin/cycles?page=2');

      expect(router.url).toBe('/admin/cycles?page=2');
      expect(adminLoaded).not.toHaveBeenCalled();
      expect(
        router.routerState.snapshot.root.firstChild?.firstChild?.firstChild
          ?.component,
      ).toBe(NoAccessPage);
    });

    it('tells the no-access page which role the page needs', async () => {
      const { router, answer } = setUp();
      await answer(aPerson({ role: 'MANAGER' }));

      await router.navigateByUrl('/admin');

      expect(
        router.routerState.snapshot.root.firstChild?.firstChild?.data,
      ).toEqual({
        minimumRole: 'HR_ADMIN',
      });
    });
  });

  describe('while the password is temporary', () => {
    it('leads every address to the change-password step, keeping where the person was going', async () => {
      const { router, answer } = setUp();
      await answer(aPerson({ role: 'HR_ADMIN', passwordIsTemporary: true }));

      await router.navigateByUrl('/admin/cycles?page=2');
      expect(router.url).toBe(
        '/change-password?returnTo=%2Fadmin%2Fcycles%3Fpage%3D2',
      );

      await router.navigateByUrl('/survey');
      expect(router.url).toBe('/change-password?returnTo=%2Fsurvey');
    });

    it('shows the step itself', async () => {
      const { router, answer } = setUp();
      await answer(aPerson({ passwordIsTemporary: true }));

      await router.navigateByUrl('/change-password?returnTo=%2Fsurvey');

      expect(router.url).toBe('/change-password?returnTo=%2Fsurvey');
    });
  });
});

describe('minimumRole', () => {
  it('matches for nobody when nobody is signed in', async () => {
    const { answer } = setUp();
    await answer(null);

    const matched = await TestBed.runInInjectionContext(() =>
      minimumRole('HR_ADMIN')({}, []),
    );

    expect(matched).toBe(false);
  });
});
