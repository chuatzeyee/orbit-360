import { USER_ROLES, type UserRole } from '@orbit360/contract';
import {
  ACCOUNT_ACTIONS,
  AccountAction,
  allowedActions,
  judge,
  rolesActorMayGive,
} from './account-rules';

const actor = (role: UserRole) => ({ id: 'actor', role });
const other = (role: UserRole) => ({ id: 'other', role });

describe('account rules', () => {
  const ON_AN_ACCOUNT: readonly AccountAction[] = ACCOUNT_ACTIONS.filter(
    (action) => action !== 'CREATE' && action !== 'CHANGE_ROLE',
  );

  describe('on another person holding STAFF or MANAGER', () => {
    it.each(
      ON_AN_ACCOUNT.flatMap((action) =>
        (['STAFF', 'MANAGER'] as const).map((held) => [action, held] as const),
      ),
    )(
      '%s of a %s account is open to both administrators',
      (action, held) => {
        expect(judge(actor('HR_ADMIN'), other(held), action)).toBeNull();
        expect(judge(actor('SUPER_ADMIN'), other(held), action)).toBeNull();
      },
    );
  });

  describe('on another person holding HR_ADMIN or SUPER_ADMIN', () => {
    it.each(
      ON_AN_ACCOUNT.flatMap((action) =>
        (['HR_ADMIN', 'SUPER_ADMIN'] as const).map(
          (held) => [action, held] as const,
        ),
      ),
    )(
      '%s of a %s account is a super administrator’s alone',
      (action, held) => {
        expect(judge(actor('HR_ADMIN'), other(held), action)).toBe(
          'ACCOUNT_NOT_MANAGEABLE',
        );
        expect(judge(actor('SUPER_ADMIN'), other(held), action)).toBeNull();
      },
    );
  });

  describe('creating', () => {
    it.each(USER_ROLES)(
      'an account with the role %s',
      (given) => {
        const administrators = given === 'HR_ADMIN' || given === 'SUPER_ADMIN';

        expect(judge(actor('SUPER_ADMIN'), null, 'CREATE', given)).toBeNull();
        expect(judge(actor('HR_ADMIN'), null, 'CREATE', given)).toBe(
          administrators ? 'ACCOUNT_NOT_MANAGEABLE' : null,
        );
      },
    );
  });

  describe('changing a role', () => {
    const cells = USER_ROLES.flatMap((held) =>
      USER_ROLES.map((given) => [held, given] as const),
    );

    it.each(cells)('from %s to %s', (held, given) => {
      const betweenStaffAndManager = [held, given].every(
        (role) => role === 'STAFF' || role === 'MANAGER',
      );

      expect(
        judge(actor('SUPER_ADMIN'), other(held), 'CHANGE_ROLE', given),
      ).toBeNull();
      expect(judge(actor('HR_ADMIN'), other(held), 'CHANGE_ROLE', given)).toBe(
        betweenStaffAndManager ? null : 'ACCOUNT_NOT_MANAGEABLE',
      );
    });
  });

  describe('on one’s own account', () => {
    it.each(['CHANGE_ROLE', 'DEACTIVATE', 'RESET_PASSWORD'] as const)(
      '%s is refused to everybody as OWN_ACCOUNT, before anything else',
      (action) => {
        for (const role of ['HR_ADMIN', 'SUPER_ADMIN'] as const) {
          const self = actor(role);
          expect(judge(self, self, action, 'STAFF')).toBe('OWN_ACCOUNT');
        }
      },
    );

    it.each(['UNLOCK', 'CHANGE_DETAILS', 'REACTIVATE'] as const)(
      '%s goes by the role the account holds',
      (action) => {
        const superAdmin = actor('SUPER_ADMIN');
        const hrAdmin = actor('HR_ADMIN');

        expect(judge(superAdmin, superAdmin, action)).toBeNull();
        expect(judge(hrAdmin, hrAdmin, action)).toBe('ACCOUNT_NOT_MANAGEABLE');
      },
    );
  });

  it.each(['STAFF', 'MANAGER'] as const)(
    '%s may do nothing to any account',
    (role) => {
      for (const action of ACCOUNT_ACTIONS) {
        expect(judge(actor(role), other('STAFF'), action, 'STAFF')).toBe(
          'ACCOUNT_NOT_MANAGEABLE',
        );
      }
    },
  );

  it('the roles an actor may give, most privileged first', () => {
    expect(rolesActorMayGive('SUPER_ADMIN')).toEqual(USER_ROLES);
    expect(rolesActorMayGive('HR_ADMIN')).toEqual(['MANAGER', 'STAFF']);
    expect(rolesActorMayGive('MANAGER')).toEqual([]);
    expect(rolesActorMayGive('STAFF')).toEqual([]);
  });

  describe('allowedActions', () => {
    const standing = { isActive: true, isLocked: false };

    it('an HR administrator and an active member of staff', () => {
      expect(
        allowedActions(actor('HR_ADMIN'), { ...other('STAFF'), ...standing }),
      ).toEqual({
        canChangeDetails: true,
        assignableRoles: ['MANAGER'],
        canDeactivate: true,
        canReactivate: false,
        canResetPassword: true,
        canUnlock: false,
      });
    });

    it('an HR administrator and a super administrator: nothing', () => {
      expect(
        allowedActions(actor('HR_ADMIN'), {
          ...other('SUPER_ADMIN'),
          isActive: true,
          isLocked: true,
        }),
      ).toEqual({
        canChangeDetails: false,
        assignableRoles: [],
        canDeactivate: false,
        canReactivate: false,
        canResetPassword: false,
        canUnlock: false,
      });
    });

    it('the state of the account decides reactivating and unlocking', () => {
      expect(
        allowedActions(actor('SUPER_ADMIN'), {
          ...other('HR_ADMIN'),
          isActive: false,
          isLocked: true,
        }),
      ).toEqual({
        canChangeDetails: true,
        assignableRoles: ['SUPER_ADMIN', 'MANAGER', 'STAFF'],
        canDeactivate: false,
        canReactivate: true,
        canResetPassword: false,
        canUnlock: true,
      });
    });

    it('a super administrator’s own account: details and unlocking only', () => {
      const self = actor('SUPER_ADMIN');

      expect(
        allowedActions(self, { ...self, isActive: true, isLocked: true }),
      ).toEqual({
        canChangeDetails: true,
        assignableRoles: [],
        canDeactivate: false,
        canReactivate: false,
        canResetPassword: false,
        canUnlock: true,
      });
    });
  });
});
