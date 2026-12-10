import type {
  AccountSession,
  Invitation,
  Membership,
} from '../backend/platform/platform-api';
import { afterSignIn } from './after-sign-in';

const membership = (id: string, more: Partial<Membership> = {}): Membership => ({
  id,
  name: `Workspace ${id}`,
  role: 'STAFF',
  suspended: false,
  ...more,
});

const invitation = (declined = false): Invitation => ({
  id: 'i-1',
  workspaceName: 'Workspace',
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
      ),
    ).toEqual({ kind: 'page', path: '/welcome' });
  });

  it('shows invitations before anything else', () => {
    expect(
      afterSignIn(
        session({ invitations: [invitation()], memberships: [membership('a')] }),
        { returnTo: '/reports' },
      ),
    ).toEqual({ kind: 'page', path: '/invitations' });
  });

  it('does not stop at an invitation that was declined', () => {
    expect(
      afterSignIn(session({ invitations: [invitation(true)] })),
    ).toEqual({ kind: 'page', path: '/welcome' });
  });

  it('honours the address asked for in the remembered workspace', () => {
    expect(
      afterSignIn(
        session({ memberships: [membership('a'), membership('b', { role: 'HR_ADMIN' })] }),
        {
          returnTo: '/admin/cycles',
          remembered: { id: 'b', name: 'Old name', role: 'STAFF' },
        },
      ),
    ).toEqual({
      kind: 'workspace',
      // As the platform has it now, not as the tab remembered it.
      workspace: { id: 'b', name: 'Workspace b', role: 'HR_ADMIN' },
      path: '/admin/cycles',
    });
  });

  it('honours the address asked for in the only workspace', () => {
    expect(
      afterSignIn(session({ memberships: [membership('a')] }), {
        returnTo: '/survey',
      }),
    ).toEqual({
      kind: 'workspace',
      workspace: { id: 'a', name: 'Workspace a', role: 'STAFF' },
      path: '/survey',
    });
  });

  it('opens the only workspace at its home', () => {
    expect(afterSignIn(session({ memberships: [membership('a')] }))).toEqual({
      kind: 'workspace',
      workspace: { id: 'a', name: 'Workspace a', role: 'STAFF' },
      path: '/',
    });
  });

  it('asks which, where there are several and none is remembered', () => {
    expect(
      afterSignIn(session({ memberships: [membership('a'), membership('b')] }), {
        returnTo: '/reports',
        remembered: { id: 'gone', name: 'Gone', role: 'STAFF' },
      }),
    ).toEqual({ kind: 'page', path: '/workspaces' });
  });

  it('never opens a suspended workspace unasked', () => {
    expect(
      afterSignIn(session({ memberships: [membership('a', { suspended: true })] })),
    ).toEqual({ kind: 'page', path: '/workspaces' });
  });

  it('enters none unasked when the remembered one has just refused the account', () => {
    expect(
      afterSignIn(session({ memberships: [membership('a')] }), { enter: false }),
    ).toEqual({ kind: 'page', path: '/workspaces' });
  });

  it('welcomes an account that is in no workspace and has no invitation', () => {
    expect(afterSignIn(session())).toEqual({ kind: 'page', path: '/welcome' });
  });
});
