import type { AccountSession } from '../backend/platform/platform-api';
import type { ChosenWorkspace } from './workspace.store';

export const WELCOME_PATH = '/welcome';
export const INVITATIONS_PATH = '/invitations';
export const WORKSPACES_PATH = '/workspaces';
export const NEW_WORKSPACE_PATH = '/workspaces/new';

/** Where a signed-in account goes: a page outside any workspace, or into a workspace at an address of it. */
export type Onward =
  | { readonly kind: 'page'; readonly path: string }
  | {
      readonly kind: 'workspace';
      readonly workspace: ChosenWorkspace;
      readonly path: string;
    };

export interface Arriving {
  /** The address the person was going to, already checked to be the application's own. */
  readonly returnTo?: string | null;
  /** The workspace this tab was in before, if any. */
  readonly remembered?: ChosenWorkspace | null;
  /** False where the remembered workspace has just refused the account: none is then entered unasked. */
  readonly enter?: boolean;
}

/**
 * The one rule for where an account goes once it is known who it is. An
 * address that is not verified is told so; invitations come before anything
 * else; an address asked for is honoured where the workspace is not in doubt.
 */
export function afterSignIn(
  session: AccountSession,
  { returnTo = null, remembered = null, enter = true }: Arriving = {},
): Onward {
  if (!session.emailVerified) {
    return { kind: 'page', path: WELCOME_PATH };
  }
  if (session.invitations.some((invitation) => !invitation.declined)) {
    return { kind: 'page', path: INVITATIONS_PATH };
  }
  const open = session.memberships.filter((each) => !each.suspended);
  const only = session.memberships.length === 1 ? open[0] : undefined;
  if (enter) {
    const again = remembered
      ? open.find((each) => each.id === remembered.id)
      : undefined;
    const into = again ?? only;
    if (into) {
      const { id, name, role } = into;
      return {
        kind: 'workspace',
        workspace: { id, name, role },
        path: returnTo ?? '/',
      };
    }
  }
  return {
    kind: 'page',
    path: session.memberships.length > 0 ? WORKSPACES_PATH : WELCOME_PATH,
  };
}
