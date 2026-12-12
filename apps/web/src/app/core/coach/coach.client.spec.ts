import type { CoachRequest } from '@orbit360/contract';
import type { PlatformConfig } from '../backend/platform-config';
import type { PlatformAuth } from '../backend/platform-seam';
import { askCoach, coachAddress } from './coach.client';

const CONFIG = {
  supabaseUrl: 'https://project.example',
  publishableKey: 'publishable',
  googleEnabled: true,
} as PlatformConfig;

const REQUEST: CoachRequest = {
  ws: 'ws-1',
  cycleId: 'cycle-1',
  message: 'Why the gap?',
  choice: null,
  history: [],
};

const ANSWER = {
  kind: 'REPLY',
  said: 'Why the gap?',
  reply: { text: 'A gap is a difference in view.', figures: [], quotes: [], ask: null, fixed: null },
  signature: 'm.1.0.abc',
  partial: false,
};

function auth(over: Partial<PlatformAuth> = {}): PlatformAuth & { endedCalls: number } {
  const held = {
    endedCalls: 0,
    accessToken: async () => 'token-1',
    refreshed: async () => 'token-2',
    ended: () => {
      held.endedCalls += 1;
    },
    signOut: async () => undefined,
    workspaceId: () => 'ws-1',
    ...over,
  };
  return held as PlatformAuth & { endedCalls: number };
}

function answering(...answers: (Response | Error)[]) {
  const sent: { url: string; init: RequestInit }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    const next = answers.shift();
    if (!next || next instanceof Error) {
      throw next ?? new Error('nothing left');
    }
    return next;
  }) as unknown as typeof globalThis.fetch;
  return { fetch, sent };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

describe('the one call of the coach', () => {
  it('is beside the Data API, unless the configuration names another address', () => {
    expect(coachAddress(CONFIG)).toBe('https://project.example/functions/v1/coach');
    expect(coachAddress({ ...CONFIG, coachUrl: 'http://127.0.0.1:3313/functions/v1/coach' })).toBe(
      'http://127.0.0.1:3313/functions/v1/coach',
    );
  });

  it('posts the request with the caller’s own token, no cookie and no reviewee', async () => {
    const { fetch, sent } = answering(json(200, ANSWER));
    expect(await askCoach({ config: CONFIG, auth: auth(), fetch }, REQUEST)).toEqual(ANSWER);
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe('https://project.example/functions/v1/coach');
    expect(sent[0].init.method).toBe('POST');
    expect(sent[0].init.credentials).toBe('omit');
    expect(sent[0].init.headers).toEqual({
      apikey: 'publishable',
      Authorization: 'Bearer token-1',
      'Content-Type': 'application/json',
    });
    const body = JSON.parse(String(sent[0].init.body));
    expect(Object.keys(body).sort()).toEqual(['choice', 'cycleId', 'history', 'message', 'ws']);
  });

  it('sends nothing when nobody is signed in', async () => {
    const { fetch, sent } = answering();
    const turn = await askCoach({ config: CONFIG, auth: auth({ accessToken: async () => null }), fetch }, REQUEST);
    expect(turn).toEqual({ kind: 'REFUSED', code: 'COACH_OFF' });
    expect(sent).toHaveLength(0);
  });

  it('refreshes the token once on a 401 and asks again', async () => {
    const { fetch, sent } = answering(json(401, { code: 'UNAUTHENTICATED' }), json(200, ANSWER));
    expect(await askCoach({ config: CONFIG, auth: auth(), fetch }, REQUEST)).toEqual(ANSWER);
    expect((sent[1].init.headers as Record<string, string>)['Authorization']).toBe('Bearer token-2');
  });

  it('ends the session when the token cannot be refreshed', async () => {
    const { fetch } = answering(json(401, {}));
    const keeper = auth({ refreshed: async () => null });
    expect(await askCoach({ config: CONFIG, auth: keeper, fetch }, REQUEST)).toEqual({
      kind: 'REFUSED',
      code: 'COACH_OFF',
    });
    expect(keeper.endedCalls).toBe(1);
  });

  it.each([
    ['the network fails', new Error('offline')],
    ['the answer is not JSON', new Response('<html>', { status: 200 })],
    ['the answer is not a reply of the contract', json(200, { kind: 'REPLY', reply: { text: 5 } })],
    ['the provider is down', json(503, { code: 'COACH_UNAVAILABLE', message: 'x' })],
  ])('says "cannot answer right now" when %s, and never throws or asks twice', async (_name, answer) => {
    const { fetch, sent } = answering(answer);
    expect(await askCoach({ config: CONFIG, auth: auth(), fetch }, REQUEST)).toEqual({
      kind: 'REFUSED',
      code: 'COACH_UNAVAILABLE',
    });
    expect(sent).toHaveLength(1);
  });

  it('gives a limit as the page’s own code, with nothing of the body', async () => {
    const { fetch } = answering(json(429, { code: 'COACH_LIMIT_SERVICE', message: 'provider text' }));
    expect(await askCoach({ config: CONFIG, auth: auth(), fetch }, REQUEST)).toEqual({
      kind: 'REFUSED',
      code: 'COACH_LIMIT_SERVICE',
    });
  });

  it('gives up after its time', async () => {
    const fetch = ((_: string, init: RequestInit) =>
      new Promise((_done, fail) => {
        init.signal?.addEventListener('abort', () => fail(new Error('aborted')));
      })) as unknown as typeof globalThis.fetch;
    expect(await askCoach({ config: CONFIG, auth: auth(), fetch, timeoutMs: 5 }, REQUEST)).toEqual({
      kind: 'REFUSED',
      code: 'COACH_UNAVAILABLE',
    });
  });
});
