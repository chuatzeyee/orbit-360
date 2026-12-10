import { TestBed } from '@angular/core/testing';
import { NOBODY_SIGNED_IN, PLATFORM_AUTH } from './platform-seam';

describe('the seam to whoever keeps the session', () => {
  it('stands as nobody signed in until a session keeper is provided', async () => {
    const auth = TestBed.inject(PLATFORM_AUTH);
    expect(auth).toBe(NOBODY_SIGNED_IN);
    expect(await auth.accessToken()).toBeNull();
    expect(await auth.refreshed()).toBeNull();
    expect(auth.workspaceId()).toBeNull();
    expect(() => auth.ended()).not.toThrow();
    await expect(auth.signOut()).resolves.toBeUndefined();
  });

  it('is replaced by providing the token', () => {
    const keeper = { ...NOBODY_SIGNED_IN, workspaceId: () => 'chosen' };
    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_AUTH, useValue: keeper }],
    });
    expect(TestBed.inject(PLATFORM_AUTH).workspaceId()).toBe('chosen');
  });
});
