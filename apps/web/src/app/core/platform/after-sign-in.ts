import type { AccountSession } from '../backend/platform/platform-api';
import type { ReturnPlace } from './platform-auth.service';
import type { ChosenWorkspace } from './workspace.store';

export const WELCOME_PATH = '/welcome';
export const INVITATIONS_PATH = '/invitations';
export const ORGANISATIONS_PATH = '/organisations';
export const REGISTER_PATH = '/register';
/** Shown to an account at the address of an organisation it is not in: the same page whether or not there is one. */
export const NOT_A_MEMBER_PATH = '/not-a-member';

/** The pages of an account that belong to no organisation: they live in the root place. */
export const ACCOUNT_PATHS: readonly string[] = [
  WELCOME_PATH,
  INVITATIONS_PATH,
  ORGANISATIONS_PATH,
  REGISTER_PATH,
];

/** Where a signed-in account goes: a page of its own in the root place, or into an organisation at a path of it. */
export type Onward =
  | { readonly kind: 'page'; readonly path: string }
  | {
      readonly kind: 'workspace';
      readonly workspace: ChosenWorkspace;
      readonly path: string;
    };

export interface Arriving {
  /** Where the person was going: a place and a path, each already checked. */
  readonly returnTo?: ReturnPlace | null;
  /** The organisation this tab was in before, if any. */
  readonly remembered?: ChosenWorkspace | null;
  /** False where the remembered organisation has just refused the account: none is then entered unasked. */
  readonly enter?: boolean;
}

/**
 * The one rule for where an account goes once it is known who it is. An
 * address that is not verified is told so. Somebody who asked to register an
 * organisation is taken to do it. Somebody who was going to the address of
 * an organisation they are in goes there: an invitation from some other
 * organisation, which anybody may send, never stands in the way of their
 * own. Otherwise invitations come before any organisation, and somebody who
 * was going to an address they are not in is shown the one page that says
 * so; nobody is taken into some other organisation instead.
 */
export function afterSignIn(
  session: AccountSession,
  { returnTo = null, remembered = null, enter = true }: Arriving = {},
): Onward {
  if (!session.emailVerified) {
    return { kind: 'page', path: WELCOME_PATH };
  }
  if (returnTo?.slug === null && returnTo.path === REGISTER_PATH) {
    return { kind: 'page', path: REGISTER_PATH };
  }
  const open = session.memberships.filter((each) => !each.suspended);
  const chosen = ({ id, name, role, slug }: (typeof open)[number]) => ({
    id,
    name,
    role,
    slug,
  });
  const asked = returnTo?.slug
    ? open.find((each) => each.slug === returnTo.slug)
    : undefined;
  if (returnTo && asked) {
    return { kind: 'workspace', workspace: chosen(asked), path: returnTo.path };
  }
  if (session.invitations.some((invitation) => !invitation.declined)) {
    return { kind: 'page', path: INVITATIONS_PATH };
  }
  if (returnTo?.slug) {
    return { kind: 'page', path: NOT_A_MEMBER_PATH };
  }
  const only = session.memberships.length === 1 ? open[0] : undefined;
  if (enter) {
    const again = remembered
      ? open.find((each) => each.id === remembered.id)
      : undefined;
    const into = again ?? only;
    if (into) {
      // A path asked for in the root place is a page of the account's own: inside an organisation it means nothing.
      return { kind: 'workspace', workspace: chosen(into), path: '/' };
    }
  }
  return {
    kind: 'page',
    path: session.memberships.length > 0 ? ORGANISATIONS_PATH : WELCOME_PATH,
  };
}
