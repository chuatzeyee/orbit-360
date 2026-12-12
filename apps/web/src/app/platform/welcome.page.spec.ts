import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type {
  AccountSession,
  ApiResult,
} from '../core/backend/platform/platform-api';
import { PlatformSessionStore } from '../core/platform/platform-session.store';
import { WelcomePage } from './welcome.page';

const account = (more: Partial<AccountSession> = {}): AccountSession => ({
  email: 'founder@example.test',
  emailVerified: true,
  displayName: 'Founder',
  memberships: [],
  invitations: [],
  declinedCount: 0,
  canCreateWorkspace: true,
  cannotCreateReason: null,
  ...more,
});

async function render(session: AccountSession | null, failed = false) {
  const load = vi.fn(
    async (): Promise<ApiResult<AccountSession | null>> => ({
      ok: true,
      data: session,
    }),
  );
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: PlatformSessionStore,
        useValue: { session: signal(session), failed: signal(failed), load },
      },
    ],
  });
  const fixture = TestBed.createComponent(WelcomePage);
  await fixture.whenStable();
  const page = fixture.nativeElement as HTMLElement;
  const said = () => page.textContent?.replace(/\s+/g, ' ') ?? '';
  return { page, said, load };
}

describe('WelcomePage', () => {
  it('says which address signed in and leads on to registering an organisation', async () => {
    const { page, said, load } = await render(account());

    expect(load).toHaveBeenCalledTimes(1);
    expect(page.querySelector('h1')?.textContent).toBe('Welcome to Orbit');
    expect(said()).toContain('No organisation has added founder@example.test yet');
    const register = page.querySelector('a.btn.primary');
    expect(register?.textContent?.trim()).toBe('Register an organisation');
    expect(register?.getAttribute('href')).toBe('/register');
  });

  it('offers nothing to an address Google has not verified', async () => {
    const { page, said } = await render(account({ emailVerified: false }));

    expect(page.querySelector('h1')?.textContent).toBe(
      'Google has not verified your address',
    );
    expect(said()).toContain('Orbit only accepts an address Google has verified');
    expect(page.querySelector('a.btn')).toBeNull();
  });

  it('says why an account may not register, and offers no way to', async () => {
    const { page, said } = await render(
      account({ canCreateWorkspace: false, cannotCreateReason: 'PLATFORM_FULL' }),
    );

    expect(said()).toContain('Orbit has no room for another organisation just now');
    expect(page.querySelector('a.btn')).toBeNull();
  });

  it('offers to try again where Orbit could not be reached', async () => {
    const { page, said, load } = await render(null, true);

    expect(said()).toContain('Orbit could not be reached');
    page.querySelector<HTMLButtonElement>('button.btn.secondary')?.click();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
