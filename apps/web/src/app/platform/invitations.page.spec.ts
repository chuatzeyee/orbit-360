import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type {
  AccountSession,
  ApiResult,
  Invitation,
  PlatformApi,
} from '../core/backend/platform/platform-api';
import {
  CALL_ACCOUNT,
  PlatformSessionStore,
} from '../core/platform/platform-session.store';
import { GO_TO_PLACE, HERE, type Here } from '../core/tenant/here';
import { addressOf, type TenantForm } from '../core/tenant/tenant-address';
import { InvitationsPage } from './invitations.page';

const ok = <T>(data: T): ApiResult<T> => ({ ok: true, data });

const invitation = (more: Partial<Invitation> = {}): Invitation => ({
  id: 'i-1',
  workspaceName: 'Holme Mill',
  workspaceSlug: 'holme-mill',
  role: 'STAFF',
  invitedByEmail: 'admin@example.test',
  addedAt: '2026-12-01T00:00:00.000Z',
  declined: false,
  ...more,
});

const PAGES = 'https://host.example/orbit-360/';
function hereIn(form: TenantForm, address: string, base = PAGES): Here {
  const location = new URL(address);
  return {
    place: { slug: null, routerBase: '/' },
    form,
    addressOf: (slug, path) => addressOf(slug, path, location, base, form),
  };
}

async function render(
  items: readonly Invitation[],
  here = hereIn({ kind: 'path' }, `${PAGES}invitations`),
) {
  const session: AccountSession = {
    email: 'someone@example.test',
    emailVerified: true,
    displayName: 'Someone',
    memberships: [],
    invitations: items,
    declinedCount: 0,
    canCreateWorkspace: true,
    cannotCreateReason: null,
  };
  const api = {
    invitations: vi.fn(async () => ok({ items })),
    acceptInvitation: vi.fn(async () => ok({})),
    declineInvitation: vi.fn(async () => ok({})),
  };
  const callAccount = <T>(call: (api: PlatformApi) => Promise<ApiResult<T>>) =>
    call(api as unknown as PlatformApi);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: CALL_ACCOUNT, useValue: callAccount },
      { provide: GO_TO_PLACE, useValue: vi.fn() },
      { provide: HERE, useValue: here },
      {
        provide: PlatformSessionStore,
        useValue: {
          session: signal(session),
          failed: signal(false),
          load: vi.fn(async () => ok(session)),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(InvitationsPage);
  const page = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await new Promise((done) => setTimeout(done, 5));
    fixture.detectChanges();
    await fixture.whenStable();
  };
  await settle();
  const cards = () =>
    Array.from(page.querySelectorAll('li.entry')).map(
      (each) => each.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    );
  return { page, api, settle, cards };
}

describe('InvitationsPage', () => {
  it('shows the address of the organisation on every invitation, in the path form', async () => {
    const { cards } = await render([invitation()]);
    expect(cards()[0]).toContain('Holme Mill');
    expect(cards()[0]).toContain('host.example/orbit-360/o/holme-mill/');
  });

  it('and in the subdomain form', async () => {
    const { cards } = await render(
      [invitation()],
      hereIn(
        { kind: 'subdomain', baseDomain: 'orbit.example' },
        'https://orbit.example/invitations',
        'https://orbit.example/',
      ),
    );
    expect(cards()[0]).toContain('holme-mill.orbit.example/');
  });

  it('tells two organisations of one name apart by their addresses, on the cards and on the buttons', async () => {
    const { page, cards } = await render([
      invitation(),
      invitation({ id: 'i-2', workspaceSlug: 'holme-mill-hr' }),
    ]);
    expect(cards()).toHaveLength(2);
    expect(cards()[0]).not.toEqual(cards()[1]);
    const labels = Array.from(
      page.querySelectorAll<HTMLButtonElement>('button.primary'),
    ).map((each) => each.getAttribute('aria-label'));
    expect(labels[0]).toContain('o/holme-mill/');
    expect(labels[1]).toContain('o/holme-mill-hr/');
  });

  it('asks once more before joining, naming the address, and joins only then', async () => {
    const { page, api, settle } = await render([invitation()]);
    page.querySelector<HTMLButtonElement>('button.primary')?.click();
    await settle();
    expect(api.acceptInvitation).not.toHaveBeenCalled();
    const asked = page.querySelector('[data-confirm]')?.textContent ?? '';
    expect(asked.replace(/\s+/g, ' ')).toContain(
      'Join Holme Mill at host.example/orbit-360/o/holme-mill/',
    );
    page.querySelector<HTMLButtonElement>('[data-confirm] button.primary')?.click();
    await settle();
    expect(api.acceptInvitation).toHaveBeenCalledWith('i-1');
  });
});
