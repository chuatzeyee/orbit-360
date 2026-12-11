import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { clearBackendMode, setBackendMode } from '../backend/backend-mode';
import { KEYS } from './keys';
import { GO_TO_PLACE, HERE } from '../tenant/here';
import { accountSignedIn, follow, inRootPlace } from './platform.guards';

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
    ['in which nobody chose the platform, whatever it holds', false, true],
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

  const going = (placeSlug: string | null = null) => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const goToPlace = vi.fn();
    return { router, navigate, goToPlace, ways: { router, placeSlug, goToPlace } };
  };

  it('enters an organisation by noting it and loading its own address afresh, never by a route change', async () => {
    const { navigate, goToPlace, ways } = going();
    await follow(
      {
        kind: 'workspace',
        workspace: { id: 'w-1', name: 'Works', role: 'STAFF', slug: 'works' },
        path: '/survey',
      },
      ways,
    );
    expect(goToPlace).toHaveBeenCalledExactlyOnceWith('works', '/survey');
    expect(navigate).not.toHaveBeenCalled();
    expect(JSON.parse(sessionStorage.getItem(KEYS.workspace) ?? '{}')).toEqual({
      id: 'w-1',
      name: 'Works',
      role: 'STAFF',
      slug: 'works',
    });
  });

  it('in the root place goes to a page of the account by the router, replacing the address', async () => {
    const { navigate, goToPlace, ways } = going();
    await follow({ kind: 'page', path: '/invitations' }, ways);
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/invitations', {
      replaceUrl: true,
    });
    expect(goToPlace).not.toHaveBeenCalled();
  });

  it('at an organisation’s address leaves for the root place, where the account’s pages live', async () => {
    const { navigate, goToPlace, ways } = going('works');
    await follow({ kind: 'page', path: '/invitations' }, ways);
    expect(goToPlace).toHaveBeenCalledExactlyOnceWith(null, '/invitations');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('says "not in this organisation" where the person is, in either place', async () => {
    for (const place of [null, 'works']) {
      const { navigate, goToPlace, ways } = going(place);
      await follow({ kind: 'page', path: '/not-a-member' }, ways);
      expect(navigate).toHaveBeenCalledExactlyOnceWith('/not-a-member', {
        replaceUrl: true,
      });
      expect(goToPlace).not.toHaveBeenCalled();
      navigate.mockRestore();
    }
  });

  describe('a page that lives in the root place', () => {
    const at = (slug: string | null) => {
      const goToPlace = vi.fn();
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          { provide: GO_TO_PLACE, useValue: goToPlace },
          {
            provide: HERE,
            useValue: { place: { slug, routerBase: '/' }, form: { kind: 'path' } },
          },
        ],
      });
      return goToPlace;
    };
    beforeEach(() => TestBed.resetTestingModule());

    it('is shown in the root place', () => {
      const goToPlace = at(null);
      expect(TestBed.runInInjectionContext(() => inRootPlace('/register'))).toBe(true);
      expect(goToPlace).not.toHaveBeenCalled();
    });

    it('at an organisation’s address is not drawn: the tab leaves for the root place', () => {
      const goToPlace = at('works');
      expect(TestBed.runInInjectionContext(() => inRootPlace('/register'))).toBe(false);
      expect(goToPlace).toHaveBeenCalledExactlyOnceWith(null, '/register');
    });
  });
});
