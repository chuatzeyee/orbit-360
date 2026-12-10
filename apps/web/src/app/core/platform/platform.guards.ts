import { inject } from '@angular/core';
import { Router, type UrlTree } from '@angular/router';
import { FRESH_LOAD } from '../auth/session.service';
import { SIGN_IN_PATH, returnAddress } from '../auth/return-address';
import { readBackendMode } from '../backend/backend-mode';
import {
  WORKSPACES_PATH,
  afterSignIn,
  type Onward,
} from './after-sign-in';
import { keeper } from './platform-auth.service';
import { PlatformSessionStore } from './platform-session.store';
import { chooseWorkspace, forgetWorkspace } from './workspace.choose';
import { chosenWorkspace } from './workspace.store';

/** Takes an account where the rule sends it. Entering a workspace is always a fresh load. */
export function follow(
  onward: Onward,
  router: Router,
  freshLoad: (address?: string) => void,
): Promise<boolean> {
  if (onward.kind === 'workspace') {
    chooseWorkspace(onward.workspace);
    freshLoad(onward.path);
    return Promise.resolve(true);
  }
  return router.navigateByUrl(onward.path, { replaceUrl: true });
}

/**
 * For the sign-in page in a tab of the platform. An account that is signed in
 * has no business there: it goes on to its invitations, its workspace or the
 * chooser. A tab with no session goes back to being the demonstration's, and
 * the sign-in page is loaded afresh.
 */
export async function signInOrOnward(
  goingTo: string | null,
): Promise<boolean | UrlTree> {
  const router = inject(Router);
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
  // Signed in, a workspace chosen, and still nobody: that workspace refused the account.
  const remembered = chosenWorkspace();
  if (remembered) {
    forgetWorkspace();
  }
  const read = await sessions.load();
  if (!read.ok) {
    return read.code === 'UNAUTHENTICATED'
      ? backToSignIn()
      : router.parseUrl(WORKSPACES_PATH);
  }
  const onward = afterSignIn(read.data, {
    returnTo: returnAddress(goingTo) ?? auth.takeReturnAddress(),
    enter: remembered === null,
  });
  if (onward.kind === 'page') {
    return router.parseUrl(onward.path);
  }
  chooseWorkspace(onward.workspace);
  freshLoad(onward.path);
  return false;
}

/** For the pages of an account outside any workspace: somebody must be signed in to the platform. */
export function accountSignedIn(): boolean | UrlTree {
  return readBackendMode() === 'platform' && keeper().hasSession()
    ? true
    : inject(Router).parseUrl(SIGN_IN_PATH);
}
