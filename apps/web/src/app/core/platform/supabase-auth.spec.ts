import type { PlatformConfig } from '../backend/platform-config';
import {
  authoriseAddress,
  callbackAddress,
  exchange,
  logout,
  refresh,
} from './supabase-auth';

const HOSTED: PlatformConfig = {
  supabaseUrl: 'https://project.example',
  publishableKey: 'key-for-anyone',
  googleEnabled: true,
};

const answering = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

const TOKENS = {
  access_token: 'access-1',
  refresh_token: 'refresh-1',
  expires_in: 3600,
};

describe('the calls of the sign-in server', () => {
  it('comes back to the callback folder under whatever base the site has, with its closing slash', () => {
    expect(callbackAddress('https://owner.example/orbit-360/')).toBe(
      'https://owner.example/orbit-360/auth/callback/',
    );
    expect(callbackAddress('http://localhost:4200/')).toBe(
      'http://localhost:4200/auth/callback/',
    );
  });

  it('asks for Google with the digest and the return address, and nothing added to either', () => {
    const address = new URL(
      authoriseAddress(
        HOSTED,
        'digest',
        'https://owner.example/orbit-360/auth/callback/',
      ),
    );
    expect(address.origin + address.pathname).toBe(
      'https://project.example/auth/v1/authorize',
    );
    expect(Object.fromEntries(address.searchParams)).toEqual({
      provider: 'google',
      redirect_to: 'https://owner.example/orbit-360/auth/callback/',
      code_challenge: 'digest',
      code_challenge_method: 's256',
    });
  });

  it('goes to the sign-in address of the local harness where one is configured', () => {
    expect(
      authoriseAddress(
        { ...HOSTED, authUrl: 'http://127.0.0.1:3312' },
        'digest',
        'http://localhost/auth/callback/',
      ),
    ).toMatch(/^http:\/\/127\.0\.0\.1:3312\/auth\/v1\/authorize\?/);
  });

  it('exchanges the code with the secret, sending the key and no cookie', async () => {
    const send = answering(200, TOKENS);
    const result = await exchange(HOSTED, 'the-code', 'the-secret', send);
    expect(result).toEqual({
      ok: true,
      tokens: { accessToken: 'access-1', refreshToken: 'refresh-1', expiresIn: 3600 },
    });
    const [address, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(address).toBe(
      'https://project.example/auth/v1/token?grant_type=pkce',
    );
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('omit');
    expect((init.headers as Record<string, string>)['apikey']).toBe(
      'key-for-anyone',
    );
    expect(JSON.parse(init.body as string)).toEqual({
      auth_code: 'the-code',
      code_verifier: 'the-secret',
    });
  });

  it('refreshes with the refresh token alone', async () => {
    const send = answering(200, { ...TOKENS, refresh_token: 'refresh-2' });
    const result = await refresh(HOSTED, 'refresh-1', send);
    expect(result.ok && result.tokens.refreshToken).toBe('refresh-2');
    const [address, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(address).toContain('grant_type=refresh_token');
    expect(JSON.parse(init.body as string)).toEqual({
      refresh_token: 'refresh-1',
    });
  });

  it('tells a refusal from no answer', async () => {
    expect(
      await refresh(
        HOSTED,
        'gone',
        answering(400, { error_code: 'refresh_token_not_found' }),
      ),
    ).toEqual({ ok: false, kind: 'refused', code: 'refresh_token_not_found' });
    expect(await refresh(HOSTED, 'kept', answering(503, null))).toEqual({
      ok: false,
      kind: 'unreachable',
    });
    expect(await refresh(HOSTED, 'kept', answering(429, null))).toEqual({
      ok: false,
      kind: 'unreachable',
    });
    expect(
      await refresh(
        HOSTED,
        'kept',
        vi.fn(async () => {
          throw new TypeError('no network');
        }),
      ),
    ).toEqual({ ok: false, kind: 'unreachable' });
  });

  it('does not take an answer without both tokens for a session', async () => {
    expect(
      await exchange(HOSTED, 'code', 'secret', answering(200, { access_token: 'only' })),
    ).toEqual({ ok: false, kind: 'unreachable' });
  });

  it('ends this session alone on the server, and never fails for the caller', async () => {
    const send = answering(204, null);
    await logout(HOSTED, 'access-1', send);
    const [address, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(address).toBe('https://project.example/auth/v1/logout?scope=local');
    expect((init.headers as Record<string, string>)['Authorization']).toBe(
      'Bearer access-1',
    );
    await expect(
      logout(
        HOSTED,
        'access-1',
        vi.fn(async () => {
          throw new TypeError('no network');
        }),
      ),
    ).resolves.toBeUndefined();
  });
});
