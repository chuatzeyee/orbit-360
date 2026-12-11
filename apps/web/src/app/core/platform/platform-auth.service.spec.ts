import { MODE_KEY, clearBackendMode, readBackendMode } from '../backend/backend-mode';
import type { PlatformConfig } from '../backend/platform-config';
import { KEYS, type Kept } from './keys';
import { challengeOf } from './pkce';
import {
  PlatformAuthKeeper,
  REFRESH_BEFORE_MS,
  SESSION_LIMIT_MS,
} from './platform-auth.service';

const CONFIG: PlatformConfig = {
  supabaseUrl: 'https://project.example',
  publishableKey: 'key-for-anyone',
  googleEnabled: true,
};

function memory(start: Record<string, string> = {}): Kept & { all: Map<string, string> } {
  const all = new Map(Object.entries(start));
  return {
    all,
    getItem: (key) => all.get(key) ?? null,
    setItem: (key, value) => void all.set(key, value),
    removeItem: (key) => void all.delete(key),
  };
}

interface Sent {
  readonly address: string;
  readonly body: Record<string, string>;
  readonly bearer: string | null;
}

/** A sign-in server that gives a new pair at each call, or what the test tells it to. */
function server() {
  const sent: Sent[] = [];
  let count = 0;
  let next: (() => Response | Promise<Response>) | null = null;
  const send = vi.fn(async (address: RequestInfo | URL, init?: RequestInit) => {
    sent.push({
      address: String(address),
      body: init?.body ? JSON.parse(init.body as string) : {},
      bearer: new Headers(init?.headers).get('authorization'),
    });
    if (next) {
      const answer = next;
      next = null;
      return answer();
    }
    count += 1;
    return new Response(
      JSON.stringify({
        access_token: `access-${count}`,
        refresh_token: `refresh-${count}`,
        expires_in: 3600,
      }),
      { status: 200 },
    );
  });
  return {
    send: send as unknown as typeof fetch,
    sent,
    answerOnce: (answer: () => Response | Promise<Response>) => (next = answer),
  };
}

function setUp(
  start: Record<string, string> = {},
  config: PlatformConfig | null = CONFIG,
  placeSlug: string | null = null,
) {
  const kept = memory(start);
  const api = server();
  const timers: { run: () => void; ms: number }[] = [];
  let now = 1_000_000;
  const left: string[] = [];
  const keeper = new PlatformAuthKeeper({
    config: () => Promise.resolve(config),
    fetch: api.send,
    kept,
    placeSlug: () => placeSlug,
    now: () => now,
    setTimer: (run, ms) => timers.push({ run, ms }),
    clearTimer: () => undefined,
    leaveFor: (address) => left.push(address),
    baseUri: () => 'https://owner.example/orbit-360/',
  });
  return {
    keeper,
    kept,
    api,
    timers,
    left,
    later: (ms: number) => (now += ms),
  };
}

describe('PlatformAuthKeeper', () => {
  afterEach(() => {
    clearBackendMode();
    sessionStorage.clear();
  });

  describe('starting a sign-in', () => {
    it('makes the tab the platform’s, keeps the secret and where the person was going, and leaves for Google', async () => {
      const { keeper, kept, left } = setUp();
      expect(await keeper.begin('/admin/cycles?status=ACTIVE')).toBe(true);
      expect(readBackendMode()).toBe('platform');
      expect(sessionStorage.getItem(MODE_KEY)).toBe('platform');
      // In the root place: a path, and no organisation.
      expect(JSON.parse(kept.getItem(KEYS.returnTo) ?? 'null')).toEqual({
        slug: null,
        path: '/admin/cycles?status=ACTIVE',
      });
      const verifier = kept.getItem(KEYS.pkce) ?? '';
      expect(verifier).toHaveLength(64);
      const address = new URL(left[0]);
      expect(address.searchParams.get('code_challenge')).toBe(
        await challengeOf(verifier),
      );
      expect(address.searchParams.get('redirect_to')).toBe(
        'https://owner.example/orbit-360/auth/callback/',
      );
      // The secret itself never leaves the tab.
      expect(left[0]).not.toContain(verifier);
    });

    it('keeps no return address that is not the application’s own', async () => {
      const { keeper, kept } = setUp({ [KEYS.returnTo]: '/old' });
      await keeper.begin('https://elsewhere.example/');
      expect(kept.getItem(KEYS.returnTo)).toBeNull();
    });

    it('at an organisation’s address keeps the organisation with the path, as a place and never as an address', async () => {
      const { keeper, kept } = setUp({}, CONFIG, 'northgate');
      await keeper.begin('/admin/users');
      expect(JSON.parse(kept.getItem(KEYS.returnTo) ?? 'null')).toEqual({
        slug: 'northgate',
        path: '/admin/users',
      });
      // A path that is not the application's own is dropped; the organisation is still where the person was.
      await keeper.begin('//elsewhere.example/x');
      expect(JSON.parse(kept.getItem(KEYS.returnTo) ?? 'null')).toEqual({
        slug: 'northgate',
        path: '/',
      });
      expect(kept.getItem(KEYS.returnTo)).not.toMatch(/https?:/);
    });

    it('changes nothing where this build offers no Google sign-in', async () => {
      for (const config of [null, { ...CONFIG, googleEnabled: false }]) {
        const { keeper, kept, left } = setUp({}, config);
        expect(await keeper.begin('/')).toBe(false);
        expect(left).toEqual([]);
        expect(kept.all.size).toBe(0);
        expect(readBackendMode()).toBe('fixture');
      }
    });
  });

  describe('coming back', () => {
    // The address may arrive with or without the closing slash: only its query is read.
    it.each(['?code=the-code', '?code=the-code&extra=1'])(
      'exchanges the code of %s with the kept secret and holds the session',
      async (search) => {
        const { keeper, kept, api } = setUp({ [KEYS.pkce]: 'the-secret' });
        expect(await keeper.complete(search)).toEqual({ ok: true });
        expect(api.sent[0].address).toContain('grant_type=pkce');
        expect(api.sent[0].body).toEqual({
          auth_code: 'the-code',
          code_verifier: 'the-secret',
        });
        expect(kept.getItem(KEYS.pkce)).toBeNull();
        expect(kept.getItem(KEYS.refreshToken)).toBe('refresh-1');
        expect(kept.getItem(KEYS.since)).toBe('1000000');
        expect(await keeper.accessToken()).toBe('access-1');
        expect(keeper.hasSession()).toBe(true);
      },
    );

    it('never puts the access token where a script could read it later', async () => {
      const { keeper, kept } = setUp({ [KEYS.pkce]: 'the-secret' });
      await keeper.complete('?code=the-code');
      expect([...kept.all.values()].join(' ')).not.toContain('access-1');
    });

    it.each([
      ['an error from Google', '?error=access_denied&error_description=No', { [KEYS.pkce]: 's' }],
      ['no code', '', { [KEYS.pkce]: 's' }],
      ['no kept secret', '?code=the-code', {}],
    ] as const)('with %s, asks nothing, and hands the tab back with the reason', async (_what, search, start) => {
      sessionStorage.setItem(MODE_KEY, 'platform');
      const { keeper, kept, api } = setUp({ ...start, [KEYS.returnTo]: '/admin' });
      expect(await keeper.complete(search)).toEqual({ ok: false, reason: 'google' });
      expect(api.sent).toEqual([]);
      expect(kept.getItem(KEYS.notice)).toBe('google');
      expect(kept.getItem(KEYS.pkce)).toBeNull();
      expect(kept.getItem(KEYS.returnTo)).toBeNull();
      expect(sessionStorage.getItem(MODE_KEY)).toBeNull();
      expect(keeper.hasSession()).toBe(false);
    });

    it.each([
      ['an error', '?error=x'],
      ['no code', ''],
      ['a code nobody here asked for', '?code=planted'],
    ])('leaves a session alone when a link brings %s and no sign-in is under way', async (_what, search) => {
      sessionStorage.setItem(MODE_KEY, 'platform');
      const { keeper, kept, api } = setUp({
        [KEYS.refreshToken]: 'held',
        [KEYS.since]: '5',
        [KEYS.workspace]: '{"id":"w","name":"W","role":"STAFF"}',
      });
      expect(await keeper.complete(search)).toEqual({ ok: true });
      expect(api.sent).toEqual([]);
      expect(kept.getItem(KEYS.refreshToken)).toBe('held');
      expect(kept.getItem(KEYS.since)).toBe('5');
      expect(kept.getItem(KEYS.workspace)).not.toBeNull();
      expect(kept.getItem(KEYS.notice)).toBeNull();
      expect(sessionStorage.getItem(MODE_KEY)).toBe('platform');
    });

    it('forgets the workspace and its logos with the session when a sign-in under way does not finish', async () => {
      sessionStorage.setItem('orbit.logo.w', '{}');
      const { keeper, kept } = setUp({
        [KEYS.pkce]: 's',
        [KEYS.refreshToken]: 'held',
        [KEYS.workspace]: '{"id":"w","name":"W","role":"STAFF"}',
      });
      expect(await keeper.complete('?error=access_denied')).toEqual({
        ok: false,
        reason: 'google',
      });
      expect(kept.getItem(KEYS.refreshToken)).toBeNull();
      expect(kept.getItem(KEYS.workspace)).toBeNull();
      expect(sessionStorage.getItem('orbit.logo.w')).toBeNull();
    });

    it('tells a code the server refused from a server that did not answer', async () => {
      const refused = setUp({ [KEYS.pkce]: 's' });
      refused.api.answerOnce(
        () => new Response('{"error_code":"flow_state_not_found"}', { status: 400 }),
      );
      expect(await refused.keeper.complete('?code=c')).toEqual({
        ok: false,
        reason: 'google',
      });
      const silent = setUp({ [KEYS.pkce]: 's' });
      silent.api.answerOnce(() => {
        throw new TypeError('no network');
      });
      expect(await silent.keeper.complete('?code=c')).toEqual({
        ok: false,
        reason: 'unreachable',
      });
      expect(silent.kept.getItem(KEYS.notice)).toBe('unreachable');
    });

    it('hands over the kept place once', async () => {
      const { keeper } = setUp({
        [KEYS.returnTo]: JSON.stringify({ slug: 'northgate', path: '/reports' }),
      });
      expect(keeper.takeReturnPlace()).toEqual({
        slug: 'northgate',
        path: '/reports',
      });
      expect(keeper.takeReturnPlace()).toBeNull();
    });

    it.each([
      ['/reports', null],
      ['not json', null],
      [JSON.stringify({ slug: 'Not A Slug', path: '//elsewhere.example' }), null],
      [
        JSON.stringify({ slug: '../x', path: '/reports' }),
        { slug: null, path: '/reports' },
      ],
      [
        JSON.stringify({ slug: 'northgate', path: 'https://elsewhere.example/' }),
        { slug: 'northgate', path: '/' },
      ],
    ])('reads what is kept as %j again before it is used: %j', (kept, place) => {
      const { keeper } = setUp({ [KEYS.returnTo]: kept });
      expect(keeper.takeReturnPlace()).toEqual(place);
    });
  });

  describe('refreshing', () => {
    it('after a reload, makes one refresh for everyone who asks at once, and keeps the new refresh token', async () => {
      const { keeper, kept, api } = setUp({ [KEYS.refreshToken]: 'refresh-0' });
      const tokens = await Promise.all([
        keeper.accessToken(),
        keeper.accessToken(),
        keeper.refreshed(),
      ]);
      expect(tokens).toEqual(['access-1', 'access-1', 'access-1']);
      expect(api.sent).toHaveLength(1);
      expect(api.sent[0].body).toEqual({ refresh_token: 'refresh-0' });
      expect(kept.getItem(KEYS.refreshToken)).toBe('refresh-1');
      // The next one is sent with the token that replaced it.
      await keeper.refreshed();
      expect(api.sent[1].body).toEqual({ refresh_token: 'refresh-1' });
      expect(kept.getItem(KEYS.refreshToken)).toBe('refresh-2');
    });

    it('gives the token held while it has more than a minute left, and a new one after', async () => {
      const { keeper, api, later } = setUp({ [KEYS.pkce]: 's' });
      await keeper.complete('?code=c');
      later(3600_000 - REFRESH_BEFORE_MS - 1);
      expect(await keeper.accessToken()).toBe('access-1');
      expect(api.sent).toHaveLength(1);
      later(2);
      expect(await keeper.accessToken()).toBe('access-2');
    });

    it('plans the next refresh a minute before the token runs out', async () => {
      const { keeper, timers, api } = setUp({ [KEYS.pkce]: 's' });
      await keeper.complete('?code=c');
      expect(timers).toHaveLength(1);
      expect(timers[0].ms).toBe(3600_000 - REFRESH_BEFORE_MS);
      timers[0].run();
      await keeper.refreshed();
      expect(api.sent).toHaveLength(2);
    });

    it('plans none once the session is twelve hours old: the server will refuse it whatever it is shown', async () => {
      const { keeper, kept, timers, later } = setUp({ [KEYS.pkce]: 's' });
      await keeper.complete('?code=c');
      later(SESSION_LIMIT_MS - 30 * 60 * 1000);
      await keeper.refreshed();
      // The token would run out after the twelfth hour: nothing is planned for it.
      expect(timers).toHaveLength(1);
      expect(kept.getItem(KEYS.since)).toBe('1000000');
    });

    it('ends the session when the server refuses the refresh token', async () => {
      const { keeper, kept, api } = setUp({
        [KEYS.refreshToken]: 'refresh-0',
        [KEYS.since]: '5',
        [KEYS.workspace]: '{"id":"w","name":"W","role":"STAFF"}',
      });
      api.answerOnce(
        () => new Response('{"error_code":"refresh_token_not_found"}', { status: 400 }),
      );
      expect(await keeper.refreshed()).toBeNull();
      keeper.ended();
      expect(kept.getItem(KEYS.refreshToken)).toBeNull();
      expect(kept.getItem(KEYS.since)).toBeNull();
      // The workspace stays: the person signs in again and carries on where they were.
      expect(kept.getItem(KEYS.workspace)).not.toBeNull();
    });

    it('keeps the session when the sign-in server simply did not answer', async () => {
      const { keeper, kept, api } = setUp({ [KEYS.refreshToken]: 'refresh-0' });
      api.answerOnce(() => new Response('', { status: 503 }));
      expect(await keeper.refreshed()).toBeNull();
      keeper.ended();
      expect(kept.getItem(KEYS.refreshToken)).toBe('refresh-0');
    });

    it('ends the session when the server refuses a token it has just given', async () => {
      const { keeper, kept } = setUp({ [KEYS.refreshToken]: 'refresh-0' });
      expect(await keeper.refreshed()).toBe('access-1');
      keeper.ended();
      expect(kept.getItem(KEYS.refreshToken)).toBeNull();
      expect(await keeper.accessToken()).toBeNull();
    });

    it('does not forget a session that a sign-in made after the refusal it is told of', async () => {
      const { keeper, kept } = setUp({ [KEYS.pkce]: 's' });
      // A call made before anyone was signed in was refused...
      expect(await keeper.refreshed()).toBeNull();
      // ...and the sign-in finished before that refusal was reported.
      await keeper.complete('?code=c');
      keeper.ended();
      expect(kept.getItem(KEYS.refreshToken)).toBe('refresh-1');
    });

    it('makes a call that arrives during the exchange wait for it', async () => {
      const { keeper } = setUp({ [KEYS.pkce]: 's' });
      const completing = keeper.complete('?code=c');
      expect(await keeper.accessToken()).toBe('access-1');
      await completing;
    });
  });

  describe('signing out', () => {
    it('ends the session on the server, forgets everything of the platform and hands the tab back', async () => {
      sessionStorage.setItem(MODE_KEY, 'platform');
      sessionStorage.setItem('orbit.logo.w', '{}');
      const { keeper, kept, api } = setUp({
        [KEYS.pkce]: 's',
        [KEYS.workspace]: '{"id":"w","name":"W","role":"STAFF"}',
        [KEYS.returnTo]: '/admin',
      });
      await keeper.complete('?code=c');
      await keeper.signOut();
      expect(api.sent[1].address).toBe(
        'https://project.example/auth/v1/logout?scope=local',
      );
      expect(kept.all.size).toBe(0);
      expect(sessionStorage.getItem(MODE_KEY)).toBeNull();
      expect(sessionStorage.getItem('orbit.logo.w')).toBeNull();
      expect(await keeper.accessToken()).toBeNull();
    });

    it('ends the session with a token the server will take, not one that has run out', async () => {
      const { keeper, api, later } = setUp({ [KEYS.pkce]: 's' });
      await keeper.complete('?code=c');
      later(2 * 60 * 60 * 1000);
      await keeper.signOut();
      expect(api.sent[1].address).toContain('grant_type=refresh_token');
      expect(api.sent[2].address).toContain('/logout');
      expect(api.sent[2].bearer).toBe('Bearer access-2');
    });

    it('forgets the session even when the server cannot be reached', async () => {
      const { keeper, kept, api } = setUp({ [KEYS.pkce]: 's' });
      await keeper.complete('?code=c');
      api.answerOnce(() => {
        throw new TypeError('no network');
      });
      await keeper.signOut();
      expect(kept.getItem(KEYS.refreshToken)).toBeNull();
    });
  });

  it('names the chosen workspace, or none', () => {
    expect(
      setUp({ [KEYS.workspace]: '{"id":"w-1","name":"W","role":"STAFF"}' }).keeper.workspaceId(),
    ).toBe('w-1');
    expect(setUp().keeper.workspaceId()).toBeNull();
    expect(setUp({ [KEYS.workspace]: 'not json' }).keeper.workspaceId()).toBeNull();
  });
});
