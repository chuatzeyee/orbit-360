import type {
  AccountSession,
  ApiResult,
  Membership,
} from '../backend/platform/platform-api';
import { enterTenant } from './tenant-entry';
import { chooseWorkspace } from './workspace.choose';
import { chosenWorkspace } from './workspace.store';

const membership = (slug: string, more: Partial<Membership> = {}): Membership => ({
  id: `id-${slug}`,
  name: `Name of ${slug}`,
  slug,
  role: 'HR_ADMIN',
  suspended: false,
  ...more,
});

const answering = (memberships: Membership[]) =>
  vi.fn(
    async (): Promise<ApiResult<AccountSession>> => ({
      ok: true,
      data: {
        email: 'someone@example.test',
        emailVerified: true,
        displayName: 'Someone',
        memberships,
        invitations: [],
        declinedCount: 0,
        canCreateWorkspace: true,
        cannotCreateReason: null,
      },
    }),
  );

describe('entering the organisation an address names', () => {
  afterEach(() => sessionStorage.clear());

  it('asks nothing where the tab is already in it', async () => {
    chooseWorkspace({ id: 'id-works', name: 'Works', role: 'STAFF', slug: 'works' });
    const read = answering([]);
    await enterTenant('works', read);
    expect(read).not.toHaveBeenCalled();
    expect(chosenWorkspace()?.id).toBe('id-works');
  });

  it('finds the account’s membership by the slug and notes it, whatever the tab was in before', async () => {
    chooseWorkspace({ id: 'id-other', name: 'Other', role: 'STAFF', slug: 'other' });
    await enterTenant('works', answering([membership('other'), membership('works')]));
    expect(chosenWorkspace()).toEqual({
      id: 'id-works',
      name: 'Name of works',
      role: 'HR_ADMIN',
      slug: 'works',
    });
  });

  it.each([
    ['is not in it', [membership('other')]],
    ['is in it, but it is suspended', [membership('works', { suspended: true })]],
    ['is in no organisation at all', []],
  ])('notes nothing where the account %s', async (_what, memberships) => {
    await enterTenant('works', answering(memberships));
    expect(chosenWorkspace()).toBeNull();
  });

  it('leaves what was noted alone when the account cannot be read, or the read throws', async () => {
    chooseWorkspace({ id: 'id-other', name: 'Other', role: 'STAFF', slug: 'other' });
    await enterTenant('works', async () => ({
      ok: false,
      code: 'SERVICE_UNAVAILABLE',
      platformCode: null,
      message: '',
      details: null,
    }));
    await enterTenant('works', () => Promise.reject(new Error('no network')));
    expect(chosenWorkspace()?.slug).toBe('other');
  });
});
