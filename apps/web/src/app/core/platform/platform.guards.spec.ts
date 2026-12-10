import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { clearBackendMode, setBackendMode } from '../backend/backend-mode';
import { KEYS } from './keys';
import { accountSignedIn, follow } from './platform.guards';

describe('the guards of the platform’s own pages', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });
  afterEach(() => {
    clearBackendMode();
    sessionStorage.clear();
  });

  const guard = () => TestBed.runInInjectionContext(() => accountSignedIn());

  it('lets in a tab of the platform that holds a session', () => {
    setBackendMode('platform');
    sessionStorage.setItem(KEYS.refreshToken, 'refresh');
    expect(guard()).toBe(true);
  });

  it.each([
    ['of the demonstration, whatever it holds', false, true],
    ['of the platform with no session', true, false],
  ])('sends a tab %s to sign-in', (_what, platform, held) => {
    if (platform) {
      setBackendMode('platform');
    }
    if (held) {
      sessionStorage.setItem(KEYS.refreshToken, 'refresh');
    }
    const result = guard();
    expect(result).toBeInstanceOf(UrlTree);
    expect(String(result)).toBe('/sign-in');
  });

  it('enters a workspace by remembering it and loading afresh, never by a route change', async () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl');
    const freshLoad = vi.fn();
    await follow(
      {
        kind: 'workspace',
        workspace: { id: 'w-1', name: 'Works', role: 'STAFF' },
        path: '/survey',
      },
      router,
      freshLoad,
    );
    expect(freshLoad).toHaveBeenCalledExactlyOnceWith('/survey');
    expect(navigate).not.toHaveBeenCalled();
    expect(JSON.parse(sessionStorage.getItem(KEYS.workspace) ?? '{}')).toEqual({
      id: 'w-1',
      name: 'Works',
      role: 'STAFF',
    });
  });

  it('goes to a page of the account by the router, replacing the address', async () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const freshLoad = vi.fn();
    await follow({ kind: 'page', path: '/invitations' }, router, freshLoad);
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/invitations', {
      replaceUrl: true,
    });
    expect(freshLoad).not.toHaveBeenCalled();
  });
});
