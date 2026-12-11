import { inject } from '@angular/core';
import { Router, type UrlTree } from '@angular/router';
import { FRESH_LOAD } from '../auth/session.service';
import { SIGN_IN_PATH, returnAddress } from '../auth/return-address';
import { readBackendMode } from '../backend/backend-mode';
import { GO_TO_PLACE, HERE } from '../tenant/here';
import {
  NOT_A_MEMBER_PATH,
  ORGANISATIONS_PATH,
  afterSignIn,
  type Onward,
} from './after-sign-in';
import { keeper } from './platform-auth.service';
import { PlatformSessionStore } from './platform-session.store';
import { chooseWorkspace, forgetWorkspace } from './workspace.choose';
import { chosenWorkspace, workspaceHere } from './workspace.store';

/** How an account is taken somewhere: the router for a page of this place, a fresh load for anywhere else. */
export interface Ways {
  readonly router: Router;
  /** The slug of the place this page is in, or null in the root place. */
  readonly placeSlug: string | null;
  readonly goToPlace: (slug: string | null, path: string) => void;
}

/** The ways of the page that asks, read from its injector. */
export function ways(): Ways {
  return {
    router: inject(Router),
    placeSlug: inject(HERE).place.slug,
    goToPlace: inject(GO_TO_PLACE),
  };
}

/**
 * Takes an account where the rule sends it. Entering an organisation is
 * always a fresh load of its own address. A page of the account lives in the
 * root place: from an organisation's address that is a fresh load too. The
 * one page that says "you are not in this organisation" is shown where the
 * person is.
 */
export function follow(
  onward: Onward,
  { router, placeSlug, goToPlace }: Ways,
): Promise<boolean> {
  if (onward.kind === 'workspace') {
    chooseWorkspace(onward.workspace);
    goToPlace(onward.workspace.slug, onward.path);
    return Promise.resolve(true);
  }
  if (placeSlug !== null && onward.path !== NOT_A_MEMBER_PATH) {
    goToPlace(null, onward.path);
    return Promise.resolve(true);
  }
  return router.navigateByUrl(onward.path, { replaceUrl: true });
}

/**
 * For the sign-in page in a tab of the platform. An account that is signed in
 * has no business there: it goes on to its invitations, its organisation or
 * the list of them. At an organisation's address it reaches this page only
 * when that organisation would not have it: it is then told so, and taken
 * into no other. A tab with no session is signed out, and the sign-in page is
 * loaded afresh.
 */
export async function signInOrOnward(
  goingTo: string | null,
): Promise<boolean | UrlTree> {
  const going = ways();
  const { router, placeSlug } = going;
  const freshLoad = inject(FRESH_LOAD);
  const sessions = inject(PlatformSessionStore);
  const auth = keeper();
  const backToSignIn = (): boolean => {
    auth.leave();
    freshLoad(SIGN_IN_PATH);
    return false;
  };
  if (!auth.hasSession()) {
    return backToSignIn();
  }
  // Signed in, this organisation chosen, and still nobody: it refused the account.
  const refused = workspaceHere() !== null;
  const remembered = chosenWorkspace();
  if (refused) {
    forgetWorkspace();
  }
  const read = await sessions.load();
  if (!read.ok) {
    return read.code === 'UNAUTHENTICATED'
      ? backToSignIn()
      : router.parseUrl(
          placeSlug === null ? ORGANISATIONS_PATH : NOT_A_MEMBER_PATH,
        );
  }
  let onward: Onward;
  if (placeSlug !== null) {
    // The address names the organisation. An account that is in it and was
    // not refused by it has simply not entered yet: it enters now.
    const member = refused
      ? undefined
      : read.data.memberships.find(
          (each) => each.slug === placeSlug && !each.suspended,
        );
    onward = member
      ? {
          kind: 'workspace',
          workspace: {
            id: member.id,
            name: member.name,
            role: member.role,
            slug: placeSlug,
          },
          path: returnAddress(goingTo) ?? '/',
        }
      : // Otherwise the rule, for an account that is not in it: taken into no other.
        afterSignIn(
          { ...read.data, memberships: [] },
          { returnTo: { slug: placeSlug, path: '/' } },
        );
  } else {
    const asked = returnAddress(goingTo);
    onward = afterSignIn(read.data, {
      returnTo:
        auth.takeReturnPlace() ?? (asked ? { slug: null, path: asked } : null),
      remembered,
    });
  }
  if (
    onward.kind === 'page' &&
    (placeSlug === null || onward.path === NOT_A_MEMBER_PATH)
  ) {
    return router.parseUrl(onward.path);
  }
  await follow(onward, going);
  return false;
}

/** For the pages of an account outside any organisation: somebody must be signed in to the platform. */
export function accountSignedIn(): boolean | UrlTree {
  return readBackendMode() === 'platform' && keeper().hasSession()
    ? true
    : inject(Router).parseUrl(SIGN_IN_PATH);
}

/**
 * For the same pages at an organisation's address: they live in the root
 * place, so the tab leaves for it. Nothing is drawn here.
 */
export function inRootPlace(path: string): boolean {
  const { placeSlug, goToPlace } = ways();
  if (placeSlug === null) {
    return true;
  }
  goToPlace(null, path);
  return false;
}
