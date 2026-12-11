import type {
  AccountSession,
  Invitation,
  Membership,
} from '../backend/platform/platform-api';
import { afterSignIn } from './after-sign-in';

const membership = (id: string, more: Partial<Membership> = {}): Membership => ({
  id,
  name: `Organisation ${id}`,
  slug: `org-${id}`,
  role: 'STAFF',
  suspended: false,
  ...more,
});

const chosen = (id: string, role: Membership['role'] = 'STAFF') => ({
  id,
  name: `Organisation ${id}`,
  slug: `org-${id}`,
  role,
});

const invitation = (declined = false): Invitation => ({
  id: 'i-1',
  workspaceName: 'Organisation',
  workspaceSlug: 'org-elsewhere',
  role: 'STAFF',
  invitedByEmail: 'admin@example.test',
  addedAt: '2026-12-01T00:00:00.000Z',
  declined,
});

const session = (more: Partial<AccountSession> = {}): AccountSession => ({
  email: 'someone@example.test',
  emailVerified: true,
  displayName: 'Someone',
  memberships: [],
  invitations: [],
  declinedCount: 0,
  canCreateWorkspace: true,
  cannotCreateReason: null,
  ...more,
});

describe('where an account goes once it is known who it is', () => {
  it('tells an address Google has not verified so, whatever else is true', () => {
    expect(
      afterSignIn(
        session({ emailVerified: false, email: null, memberships: [membership('a')] }),
        { returnTo: { slug: null, path: '/register' } },
      ),
    ).toEqual({ kind: 'page', path: '/welcome' });
  });

  it('takes somebody who asked to register an organisation to do it, invitations and organisations notwithstanding', () => {
    expect(
      afterSignIn(
        session({ invitations: [invitation()], memberships: [membership('a')] }),
        { returnTo: { slug: null, path: '/register' } },
      ),
    ).toEqual({ kind: 'page', path: '/register' });
  });

  it('does not read a path of that name inside an organisation as the wish to register', () => {
    expect(
      afterSignIn(session({ memberships: [membership('a')] }), {
        returnTo: { slug: 'org-a', path: '/register' },
      }),
    ).toEqual({ kind: 'workspace', workspace: chosen('a'), path: '/register' });
  });

  it('takes somebody going to their own organisation there, whatever invitations some other organisation has sent', () => {
    expect(
      afterSignIn(
        session({ invitations: [invitation()], memberships: [membership('a')] }),
        { returnTo: { slug: 'org-a', path: '/reports' } },
      ),
    ).toEqual({ kind: 'workspace', workspace: chosen('a'), path: '/reports' });
  });

  it('shows invitations before any organisation that was not asked for, and before saying somebody is not a member', () => {
    expect(
      afterSignIn(
        session({ invitations: [invitation()], memberships: [membership('a')] }),
        { remembered: chosen('a') },
      ),
    ).toEqual({ kind: 'page', path: '/invitations' });
    expect(
      afterSignIn(
        session({ invitations: [invitation()], memberships: [membership('a')] }),
        { returnTo: { slug: 'org-b', path: '/reports' } },
      ),
    ).toEqual({ kind: 'page', path: '/invitations' });
  });

  it('does not stop at an invitation that was declined', () => {
    expect(
      afterSignIn(session({ invitations: [invitation(true)] })),
    ).toEqual({ kind: 'page', path: '/welcome' });
  });

  it('goes to the organisation whose address was asked for, at the path asked for, whatever the tab remembered', () => {
    expect(
      afterSignIn(
        session({ memberships: [membership('a'), membership('b', { role: 'HR_ADMIN' })] }),
        {
          returnTo: { slug: 'org-b', path: '/admin/cycles' },
          remembered: { ...chosen('a') },
        },
      ),
    ).toEqual({
      kind: 'workspace',
      workspace: chosen('b', 'HR_ADMIN'),
      path: '/admin/cycles',
    });
  });

  it.each([
    ['an organisation the account is not in', [membership('a')]],
    ['one that is suspended', [membership('b', { suspended: true })]],
    ['one that does not exist', []],
  ])(
    'says the same of %s: not a member, and takes the account into no other',
    (_what, memberships) => {
      expect(
        afterSignIn(session({ memberships }), {
          returnTo: { slug: 'org-b', path: '/admin/cycles' },
          remembered: chosen('a'),
        }),
      ).toEqual({ kind: 'page', path: '/not-a-member' });
    },
  );

  it('with no address asked for, opens the remembered organisation at its home, as the platform has it now', () => {
    expect(
      afterSignIn(
        session({ memberships: [membership('a'), membership('b', { role: 'HR_ADMIN' })] }),
        { remembered: { ...chosen('b'), name: 'Old name' } },
      ),
    ).toEqual({ kind: 'workspace', workspace: chosen('b', 'HR_ADMIN'), path: '/' });
  });

  it('opens the only organisation at its home; a path of the root place means nothing inside it', () => {
    expect(afterSignIn(session({ memberships: [membership('a')] }))).toEqual({
      kind: 'workspace',
      workspace: chosen('a'),
      path: '/',
    });
    expect(
      afterSignIn(session({ memberships: [membership('a')] }), {
        returnTo: { slug: null, path: '/survey' },
      }),
    ).toEqual({ kind: 'workspace', workspace: chosen('a'), path: '/' });
  });

  it('asks which, where there are several and none is remembered', () => {
    expect(
      afterSignIn(session({ memberships: [membership('a'), membership('b')] }), {
        remembered: { id: 'gone', name: 'Gone', role: 'STAFF', slug: 'gone' },
      }),
    ).toEqual({ kind: 'page', path: '/organisations' });
  });

  it('never opens a suspended organisation unasked', () => {
    expect(
      afterSignIn(session({ memberships: [membership('a', { suspended: true })] })),
    ).toEqual({ kind: 'page', path: '/organisations' });
  });

  it('enters none unasked when the remembered one has just refused the account', () => {
    expect(
      afterSignIn(session({ memberships: [membership('a')] }), { enter: false }),
    ).toEqual({ kind: 'page', path: '/organisations' });
  });

  it('welcomes an account that is in no organisation and has no invitation', () => {
    expect(afterSignIn(session())).toEqual({ kind: 'page', path: '/welcome' });
  });
});
