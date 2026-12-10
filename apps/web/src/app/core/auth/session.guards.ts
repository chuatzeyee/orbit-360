import {
  EnvironmentInjector,
  inject,
  runInInjectionContext,
} from '@angular/core';
import {
  type CanActivateChildFn,
  type CanActivateFn,
  type CanMatchFn,
  type Route,
  Router,
  type Routes,
  type UrlTree,
} from '@angular/router';
import { USER_ROLES, type UserRole } from '@orbit360/contract';
import { readBackendMode } from '../backend/backend-mode';
import { firstPageFor } from '../layout/navigation';
import {
  CHANGE_PASSWORD_PATH,
  RETURN_TO,
  SIGN_IN_PATH,
} from './return-address';
import { SessionService } from './session.service';

// Every guard here awaits the session before it decides anything, so a reload or a
// pasted address is judged by who is signed in and never by an empty value. While the session is not known the router holds the navigation and the
// root component shows the loading state.

/** Whether a role is the minimum or above it. The contract lists the roles most privileged first. */
export function roleAtLeast(role: UserRole, minimum: UserRole): boolean {
  return USER_ROLES.indexOf(role) <= USER_ROLES.indexOf(minimum);
}

/** To the sign-in page or the change-password step, carrying where the person was going. */
function aside(router: Router, path: string, goingTo: string): UrlTree {
  return router.createUrlTree([path], {
    queryParams: goingTo === '/' ? {} : { [RETURN_TO]: goingTo },
  });
}

/**
 * For the one parent of every page but the sign-in page: a person who is
 * not signed in is shown the sign-in page, and one whose password is temporary the
 * change-password step, whatever address they opened.
 */
export const signedIn: CanActivateChildFn = async (_route, state) => {
  const router = inject(Router);
  const person = await inject(SessionService).whenKnown();
  if (!person) {
    return aside(router, SIGN_IN_PATH, state.url);
  }
  const atTheStep = state.url.split(/[?#]/)[0] === CHANGE_PASSWORD_PATH;
  return person.passwordIsTemporary && !atTheStep
    ? aside(router, CHANGE_PASSWORD_PATH, state.url)
    : true;
};

/**
 * For the sign-in page: a signed-in person is taken to their own first page.
 * In a tab of the platform an account may be signed in with no workspace
 * chosen yet: the platform's own rule then says where it goes, and a tab with
 * no session at all becomes the demonstration's again.
 */
export const signedOutOnly: CanActivateFn = async (route) => {
  const router = inject(Router);
  const injector = inject(EnvironmentInjector);
  const person = await inject(SessionService).whenKnown();
  if (person) {
    return router.parseUrl(firstPageFor(person.role));
  }
  if (readBackendMode() !== 'platform') {
    return true;
  }
  const { signInOrOnward } = await import('../platform/platform.guards');
  return runInInjectionContext(injector, () =>
    signInOrOnward(route.queryParamMap.get(RETURN_TO)),
  );
};

/** A guard of the platform's own pages, fetched only in a tab of the platform. */
export function platformGuard(name: 'accountSignedIn'): CanActivateFn {
  return async () => {
    const injector = inject(EnvironmentInjector);
    const guards = await import('../platform/platform.guards');
    return runInInjectionContext(injector, () => guards[name]());
  };
}

/**
 * For an address that matches no page, which both a signed-in person and one who is
 * not may meet: it waits for the session, so the not-found page is never drawn before
 * the shell knows whom it is for, and a person whose password is
 * temporary is still held at the change-password step.
 */
export const sessionKnown: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  const person = await inject(SessionService).whenKnown();
  return person?.passwordIsTemporary
    ? aside(router, CHANGE_PASSWORD_PATH, state.url)
    : true;
};

/** For the root address, which is nobody's page: on to the person's own first page. */
export const toFirstPage: CanActivateFn = async () => {
  const router = inject(Router);
  const person = await inject(SessionService).whenKnown();
  return router.parseUrl(firstPageFor(person?.role ?? null));
};

/** Whether the signed-in person holds the role or one above it. A refused match loads nothing of the route. */
export function minimumRole(role: UserRole): CanMatchFn {
  return async () => {
    const person = await inject(SessionService).whenKnown();
    return !!person && roleAtLeast(person.role, role);
  };
}

/**
 * A route for people who hold a role or one above it, followed by the no-access page
 * at the same address for everyone else: they are told so where they are,
 * not taken elsewhere, and none of the route's code or data is fetched for them. The
 * server refuses every operation whatever a page does; this is a courtesy.
 */
export function withMinimumRole(route: Route, role: UserRole): Routes {
  return [
    { ...route, canMatch: [...(route.canMatch ?? []), minimumRole(role)] },
    {
      path: route.path,
      data: { minimumRole: role },
      children: [
        {
          path: '**',
          title: 'No access',
          loadComponent: () =>
            import('../layout/no-access.page').then((m) => m.NoAccessPage),
        },
      ],
    },
  ];
}
