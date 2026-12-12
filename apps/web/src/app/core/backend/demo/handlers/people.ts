import {
  PERSON_SORT_FIELDS,
  PERSON_STATUS_FILTERS,
  USER_ROLES,
  type ChangeRoleRequest,
  type IsoDateTime,
  type OrgUnitId,
  type Page,
  type PeopleDirectoryOverview,
  type PersonDetail,
  type PersonSummary,
  type ReactivatePersonResult,
  type TemporaryPasswordResult,
  type UserId,
  type UserRole,
} from '@orbit360/contract';
import {
  organisationOrgUnitMapper,
  userAccountRules,
  userPersonPlaceRules,
} from '@orbit360/engine';
import { refuse } from '../../answers';
import { read, write, type WriteContext } from '../context';
import { nameUnitOf, userOf } from '../logic/people';
import {
  personDetailOf,
  personOf,
  personSummaryOf,
} from '../logic/people-directory';
import {
  changeDetails,
  createPerson,
  readCreatePerson,
  readUpdatePerson,
} from '../logic/person-changes';
import { oneOfThese, readBody, readNoBody } from '../logic/request-body';
import {
  PAGING,
  byName,
  byText,
  holds,
  identifier,
  oneOf,
  orderOf,
  pageOf,
  pageWindow,
  readQuery,
  sortingBy,
  trueOrFalse,
} from '../../query';
import type { ModuleRoutes } from '../registry';
import type { OrgUnitRow, ReadState, UserRow } from '../state';
import { withRow } from '../store';

/**
 * The people directory and the administrators' actions on accounts. Who may
 * act on whom is the engine's rule, applied to every action. The
 * demonstration has no credential of any kind: creating or reactivating a
 * person issues no password, nobody is ever locked, and there is no password
 * to reset.
 */

const REFUSALS: Readonly<Record<userAccountRules.AccountRefusal, string>> = {
  ACCOUNT_NOT_MANAGEABLE: 'Only a super administrator can do this.',
  OWN_ACCOUNT: 'This cannot be done to your own account.',
};

/** Applies the account rule, refusing with the code it gives. */
function mustBeAllowed(
  actor: UserRow,
  account: UserRow | null,
  action: userAccountRules.AccountAction,
  roleGiven?: UserRole,
): void {
  const refused = userAccountRules.judge(actor, account, action, roleGiven);
  if (refused !== null) {
    throw refuse(refused, REFUSALS[refused]);
  }
}

/** At least one active super administrator must remain. */
function anotherSuperAdminMustRemain(state: ReadState, userId: string): void {
  const another = state.users.some(
    (user) =>
      user.id !== userId && user.role === 'SUPER_ADMIN' && user.isActive,
  );
  if (!another) {
    throw refuse(
      'LAST_SUPER_ADMIN',
      'Another active super administrator must exist first.',
    );
  }
}

/** The name of the entry beside a person's name, for the order of the list; people with none come first. */
const unitNameOf = (state: ReadState, user: UserRow): string =>
  nameUnitOf(state, user.unitId)?.name ?? '';

/** The whole list in the order it is shown: each entry followed by what is inside it, by name. */
export function unitsInOrder(state: ReadState): OrgUnitRow[] {
  return organisationOrgUnitMapper.inListOrder(
    [...state.orgUnits].sort(
      (a, b) => byName(a.name, b.name) || byText(a.id, b.id),
    ),
  );
}

function listed(
  state: ReadState,
  query: ReadonlyMap<string, readonly string[]>,
): Page<PersonSummary> {
  const asked = readQuery(query, {
    ...PAGING,
    ...sortingBy(PERSON_SORT_FIELDS),
    role: oneOf(USER_ROLES),
    status: oneOf(PERSON_STATUS_FILTERS),
    unitId: identifier<OrgUnitId>(),
    managerId: identifier<UserId>(),
    reportingLineNeedsAttention: trueOrFalse,
  });
  const { sort, direction } = orderOf(asked, {
    sort: 'displayName',
    direction: 'asc',
  });
  const sign = direction === 'desc' ? -1 : 1;
  const keyOf = (user: UserRow): string =>
    sort === 'unit' ? unitNameOf(state, user) : user[sort];
  // The entry asked for and every entry below it.
  const within =
    asked.unitId === undefined
      ? null
      : userPersonPlaceRules.treeOf(asked.unitId, state.orgUnits);
  const status = asked.status ?? 'ACTIVE';
  const managerIsActive = (user: UserRow): boolean =>
    userOf(state, user.managerId)?.isActive === true;
  const rows = state.users
    .filter(
      (user) => status === 'ALL' || user.isActive === (status === 'ACTIVE'),
    )
    .filter(
      (user) =>
        holds(user.displayName, asked.search) ||
        holds(user.username, asked.search) ||
        holds(user.email, asked.search),
    )
    .filter((user) => asked.role === undefined || user.role === asked.role)
    .filter(
      (user) =>
        within === null || (user.unitId !== null && within.has(user.unitId)),
    )
    .filter(
      (user) =>
        asked.managerId === undefined || user.managerId === asked.managerId,
    )
    .filter(
      (user) =>
        asked.reportingLineNeedsAttention === undefined ||
        managerIsActive(user) !== asked.reportingLineNeedsAttention,
    )
    .sort(
      (a, b) => sign * byName(keyOf(a), keyOf(b)) || sign * byText(a.id, b.id),
    )
    .map((user) => personSummaryOf(state, user));
  return pageOf(rows, pageWindow(asked));
}

/** One change of the active state or the role, with its audit entry; nothing where nothing differs. */
function changeAccount(
  context: WriteContext,
  account: UserRow,
  change: Partial<Pick<UserRow, 'role' | 'isActive'>>,
  action: 'ROLE_CHANGED' | 'USER_DEACTIVATED' | 'USER_REACTIVATED',
): PersonDetail {
  const { state, me, now } = context;
  const next: UserRow = {
    ...account,
    ...change,
    updatedAt: now.toISOString() as IsoDateTime,
  };
  state.users = withRow(state.users, next);
  context.audit({
    action,
    entityType: 'USER',
    entityId: account.id,
    entityLabel: account.displayName,
    facts:
      change.role === undefined
        ? { isActiveBefore: account.isActive, isActiveAfter: next.isActive }
        : { roleBefore: account.role, roleAfter: next.role },
  });
  return personDetailOf(state, next, me);
}

export const peopleRoutes: ModuleRoutes = {
  'GET /users': read('HR_ADMIN', ({ state, query }) => listed(state, query)),

  'GET /users/overview': read(
    'HR_ADMIN',
    ({ state, me }): PeopleDirectoryOverview => ({
      totalCount: state.users.length,
      deactivatedCount: state.users.filter(({ isActive }) => !isActive).length,
      units: unitsInOrder(state).map((entry) => ({
        ...organisationOrgUnitMapper.toOrgUnitRef(entry),
        parentId: entry.parentId,
      })),
      creatableRoles: userAccountRules.rolesActorMayGive(me.role),
    }),
  ),

  'GET /users/:userId': read('HR_ADMIN', ({ state, params, me }) =>
    personDetailOf(state, personOf(state, params['userId']), me),
  ),

  'POST /users': write('HR_ADMIN', (context): TemporaryPasswordResult => {
    const { state, me, now } = context;
    const request = readCreatePerson(context.body);
    mustBeAllowed(me, null, 'CREATE', request.role);
    const username = request.username.toLocaleLowerCase();
    if (
      state.users.some((user) => user.username.toLocaleLowerCase() === username)
    ) {
      throw refuse('USERNAME_TAKEN', 'That username is already in use.');
    }
    const { person, facts } = createPerson(
      state,
      request,
      context.newId<UserId>(),
      now,
    );
    context.audit({
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: person.id,
      entityLabel: person.displayName,
      facts: facts ?? {},
    });
    // The contract's field for a password issued once is left empty: the
    // demonstration issues none, and the new person signs in from the list.
    return { person: personDetailOf(state, person, me), temporaryPassword: '' };
  }),

  'PATCH /users/:userId': write('HR_ADMIN', (context): PersonDetail => {
    const { state, params, me, now } = context;
    const request = readUpdatePerson(context.body);
    const person = personOf(state, params['userId']);
    mustBeAllowed(me, person, 'CHANGE_DETAILS');
    if (person.updatedAt !== request.expectedUpdatedAt) {
      throw refuse(
        'PERSON_CHANGED',
        'Someone else has changed this person since this copy was read.',
      );
    }
    const changed = changeDetails(state, person, request, now);
    if (changed.facts !== null) {
      context.audit({
        action: 'USER_CHANGED',
        entityType: 'USER',
        entityId: person.id,
        entityLabel: changed.person.displayName,
        facts: changed.facts,
      });
    }
    return personDetailOf(state, changed.person, me);
  }),

  'PUT /users/:userId/role': write('HR_ADMIN', (context): PersonDetail => {
    const { state, params, me } = context;
    const { role } = readBody<ChangeRoleRequest>(context.body, {
      role: oneOfThese(USER_ROLES),
    });
    const account = personOf(state, params['userId']);
    mustBeAllowed(me, account, 'CHANGE_ROLE', role);
    if (account.role === role) {
      return personDetailOf(state, account, me);
    }
    if (account.role === 'SUPER_ADMIN' && account.isActive) {
      anotherSuperAdminMustRemain(state, account.id);
    }
    return changeAccount(context, account, { role }, 'ROLE_CHANGED');
  }),

  'POST /users/:userId/deactivate': write('HR_ADMIN', (context) => {
    const { state, params, me } = context;
    readNoBody(context.body);
    const account = personOf(state, params['userId']);
    mustBeAllowed(me, account, 'DEACTIVATE');
    if (!account.isActive) {
      return personDetailOf(state, account, me);
    }
    if (account.role === 'SUPER_ADMIN') {
      anotherSuperAdminMustRemain(state, account.id);
    }
    return changeAccount(
      context,
      account,
      { isActive: false },
      'USER_DEACTIVATED',
    );
  }),

  'POST /users/:userId/reactivate': write(
    'HR_ADMIN',
    (context): ReactivatePersonResult => {
      const { state, params, me } = context;
      readNoBody(context.body);
      const account = personOf(state, params['userId']);
      mustBeAllowed(me, account, 'REACTIVATE');
      // No password is issued either way: the demonstration has none.
      return {
        person: account.isActive
          ? personDetailOf(state, account, me)
          : changeAccount(
              context,
              account,
              { isActive: true },
              'USER_REACTIVATED',
            ),
        temporaryPassword: null,
      };
    },
  ),

  // The account rule is applied as for any action; then the truth: there is
  // no password in the demonstration, so there is none to reset.
  'POST /users/:userId/reset-password': read(
    'HR_ADMIN',
    ({ state, params, me, body }) => {
      readNoBody(body);
      mustBeAllowed(me, personOf(state, params['userId']), 'RESET_PASSWORD');
      throw refuse(
        'CONFLICT',
        'The demonstration has no passwords, so there is none to reset.',
        { fields: [] },
      );
    },
  ),

  // Nobody is ever locked, and an account that is not locked is left as it is.
  'POST /users/:userId/unlock': read(
    'HR_ADMIN',
    ({ state, params, me, body }) => {
      readNoBody(body);
      const account = personOf(state, params['userId']);
      mustBeAllowed(me, account, 'UNLOCK');
      return personDetailOf(state, account, me);
    },
  ),
};
