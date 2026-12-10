import {
  USER_ROLES,
  type PersonAllowedActions,
  type UserRole,
} from '@orbit360/contract';

/**
 * Who may act on which account: the rule ( for
 * unlocking), written once. The account service applies it to every action,
 * and the people import to every row.
 *
 * Not judged here, because it depends on what others do at the same moment:
 * that an active super administrator remains. The account service judges
 * that inside the transaction of the change.
 */

export const ACCOUNT_ACTIONS = [
  'CREATE',
  'CHANGE_DETAILS',
  'CHANGE_ROLE',
  'DEACTIVATE',
  'REACTIVATE',
  'RESET_PASSWORD',
  'UNLOCK',
] as const;
export type AccountAction = (typeof ACCOUNT_ACTIONS)[number];

/** The code a refused action is answered with. */
export type AccountRefusal = 'OWN_ACCOUNT' | 'ACCOUNT_NOT_MANAGEABLE';

/** Who is acting or acted on: the identifier and the recorded role. */
export interface AccountHolder {
  readonly id: string;
  readonly role: UserRole;
}

/** What nobody may do to their own account. */
const NEVER_TO_ONESELF: readonly AccountAction[] = [
  'CHANGE_ROLE',
  'DEACTIVATE',
  'RESET_PASSWORD',
];

/**
 * A super administrator manages accounts of every role; an HR administrator
 * those holding `STAFF` or `MANAGER`; nobody else manages any.
 */
function manages(actorRole: UserRole, role: UserRole): boolean {
  return (
    actorRole === 'SUPER_ADMIN' ||
    (actorRole === 'HR_ADMIN' && (role === 'STAFF' || role === 'MANAGER'))
  );
}

/**
 * Whether `actor` may do `action` to `account`: `null` when allowed,
 * otherwise the refusal, `OWN_ACCOUNT` before `ACCOUNT_NOT_MANAGEABLE`.
 * `account` is `null` for a creation. `roleGiven` is the role a creation or
 * a change of role gives: the actor must be allowed that role too.
 */
export function judge(
  actor: AccountHolder,
  account: AccountHolder | null,
  action: AccountAction,
  roleGiven?: UserRole,
): AccountRefusal | null {
  if (account?.id === actor.id && NEVER_TO_ONESELF.includes(action)) {
    return 'OWN_ACCOUNT';
  }
  const roles = [account?.role, roleGiven].filter(
    (role): role is UserRole => role !== undefined,
  );
  const allowed =
    roles.length > 0 && roles.every((role) => manages(actor.role, role));
  return allowed ? null : 'ACCOUNT_NOT_MANAGEABLE';
}

/** The roles an actor may give a new person, most privileged first. */
export function rolesActorMayGive(actorRole: UserRole): readonly UserRole[] {
  return USER_ROLES.filter((role) => manages(actorRole, role));
}

/** An account as the reader's controls need it. */
export interface AccountState extends AccountHolder {
  readonly isActive: boolean;
  readonly isLocked: boolean;
}

/**
 * The rule worked out for a reader and an account as it stands, so that the
 * interface shows a control only where the action would be accepted. A
 * courtesy: the account service decides again on every request.
 */
export function allowedActions(
  reader: AccountHolder,
  account: AccountState,
): PersonAllowedActions {
  const may = (action: AccountAction, roleGiven?: UserRole): boolean =>
    judge(reader, account, action, roleGiven) === null;
  return {
    canChangeDetails: may('CHANGE_DETAILS'),
    assignableRoles: USER_ROLES.filter(
      (role) => role !== account.role && may('CHANGE_ROLE', role),
    ),
    canDeactivate: account.isActive && may('DEACTIVATE'),
    canReactivate: !account.isActive && may('REACTIVATE'),
    canResetPassword: account.isActive && may('RESET_PASSWORD'),
    canUnlock: account.isLocked && may('UNLOCK'),
  };
}
