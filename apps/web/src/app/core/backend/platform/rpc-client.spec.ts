import type { PlatformAuth } from '../platform-seam';
import { createRpcClient } from './rpc-client';

const CONFIG = {
  supabaseUrl: 'https://project.example.test',
  publishableKey: 'key',
  googleEnabled: true,
};

interface Sent {
  readonly address: string;
  readonly headers: Record<string, string>;
  readonly body: string;
}

function setUp(answers: readonly [number, unknown][], fresh: string | null = 'fresh') {
  const sent: Sent[] = [];
  const seen = { refreshes: 0, ended: 0 };
  const auth: PlatformAuth = {
    accessToken: () => Promise.resolve('held'),
    refreshed: () => {
      seen.refreshes += 1;
      return Promise.resolve(fresh);
    },
    ended: () => void (seen.ended += 1),
    signOut: () => Promise.resolve(),
    workspaceId: () => null,
  };
  const fetcher = ((address: string, init: RequestInit) => {
    sent.push({
      address,
      headers: init.headers as Record<string, string>,
      body: init.body as string,
    });
    const [status, body] = answers[sent.length - 1];
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'sb-request-id': `request-${sent.length}` },
      }),
    );
  }) as unknown as typeof fetch;
  return { rpc: createRpcClient({ config: CONFIG, auth, fetch: fetcher }), sent, seen, auth };
}

describe('the client of the Data API', () => {
  it('posts the arguments by name with the key and the token, and always a body', async () => {
    const { rpc, sent } = setUp([[200, { id: 1 }], [200, null]]);
    expect(await rpc('me', { ws: 'w' })).toEqual({
      ok: true,
      data: { id: 1 },
      requestId: 'request-1',
    });
    await rpc('session');
    expect(sent[0].address).toBe('https://project.example.test/rest/v1/rpc/me');
    expect(sent[0].headers).toMatchObject({ apikey: 'key', Authorization: 'Bearer held' });
    expect(sent[0].body).toBe('{"ws":"w"}');
    expect(sent[1].body).toBe('{}');
  });

  it('sends the key alone for a visitor who is not signed in', async () => {
    const { rpc, sent, auth } = setUp([[200, {}]]);
    auth.accessToken = () => Promise.resolve(null);
    await rpc('platform_status');
    expect(sent[0].headers['Authorization']).toBeUndefined();
    expect(sent[0].headers['apikey']).toBe('key');
  });

  it('refreshes once after a 401 and tries the call once more', async () => {
    const { rpc, sent, seen } = setUp([[401, { code: 'PGRST301' }], [200, 'answered']]);
    expect(await rpc('me')).toMatchObject({ ok: true, data: 'answered' });
    expect(seen).toEqual({ refreshes: 1, ended: 0 });
    expect(sent.map(({ headers }) => headers['Authorization'])).toEqual([
      'Bearer held',
      'Bearer fresh',
    ]);
  });

  it('ends the session when the fresh token is refused too, and tries no third time', async () => {
    const { rpc, sent, seen } = setUp([[401, null], [401, null], [200, 'never']]);
    expect(await rpc('me')).toMatchObject({ ok: false, status: 401 });
    expect(sent).toHaveLength(2);
    expect(seen).toEqual({ refreshes: 1, ended: 1 });
  });

  it('ends the session when there is nothing to refresh with', async () => {
    const { rpc, sent, seen } = setUp([[401, null]], null);
    expect(await rpc('me')).toMatchObject({ ok: false, status: 401 });
    expect(sent).toHaveLength(1);
    expect(seen).toEqual({ refreshes: 1, ended: 1 });
  });

  it('hands a refusal of the database back as it came, without a refresh', async () => {
    const { rpc, seen } = setUp([[404, { code: 'NOT_FOUND', message: 'No.' }]]);
    expect(await rpc('person')).toEqual({
      ok: false,
      status: 404,
      body: { code: 'NOT_FOUND', message: 'No.' },
    });
    expect(seen.refreshes).toBe(0);
  });

  it('answers status 0 where no answer arrived', async () => {
    const { auth } = setUp([]);
    const rpc = createRpcClient({
      config: CONFIG,
      auth,
      fetch: (() => Promise.reject(new TypeError('offline'))) as unknown as typeof fetch,
    });
    expect(await rpc('me')).toEqual({ ok: false, status: 0, body: null });
  });

  it('answers status 0 where the answer was cut off before its body arrived, and never an empty answer', async () => {
    const { auth } = setUp([]);
    const cut = {
      ok: true,
      status: 200,
      headers: new Headers(),
      text: () => Promise.reject(new TypeError('aborted')),
    };
    const rpc = createRpcClient({
      config: CONFIG,
      auth,
      fetch: (() => Promise.resolve(cut)) as unknown as typeof fetch,
    });
    expect(await rpc('site_settings')).toEqual({ ok: false, status: 0, body: null });
  });
});
