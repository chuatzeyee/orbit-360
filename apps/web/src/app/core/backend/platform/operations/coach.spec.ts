import type { Asked } from '../context';
import {
  coachMeter,
  coachSettings,
  coachStatus,
  coachTurn,
  coachUseful,
  saveCoachSettings,
  setCycleCoach,
} from './coach';

function asked(over: { body?: unknown; answer?: unknown; fetch?: typeof fetch } = {}) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    calls.push({ name, args });
    return over.answer ?? {};
  };
  const request = {
    body: over.body ?? null,
    params: { cycleId: 'cycle-1' },
    call,
    workspace: () => 'ws-1',
    config: { supabaseUrl: 'https://project.example', publishableKey: 'k', googleEnabled: true },
    auth: {
      accessToken: async () => 'token',
      refreshed: async () => null,
      ended: () => undefined,
      signOut: async () => undefined,
      workspaceId: () => 'ws-1',
    },
    fetch: over.fetch,
  } as unknown as Asked;
  return { request, calls };
}

describe('the coach on the platform', () => {
  it('reads the switches, the status and the meter each from one function of the database', async () => {
    const settings = asked();
    await coachSettings(settings.request);
    expect(settings.calls).toEqual([{ name: 'coach_settings', args: {} }]);

    const status = asked();
    await coachStatus(status.request);
    expect(status.calls).toEqual([{ name: 'coach_status', args: { cycle_id: 'cycle-1' } }]);
  });

  it('saves the switch with the counter apart from the body', async () => {
    const { request, calls } = asked({ body: { on: true, supportContact: 'People team', editCounter: 3 } });
    await saveCoachSettings(request);
    expect(calls).toEqual([
      {
        name: 'save_coach_settings',
        args: { body: JSON.stringify({ on: true, supportContact: 'People team' }), edit_counter: 3 },
      },
    ]);
  });

  it('sets a cycle’s switch by the name the database gives it', async () => {
    const { request, calls } = asked({ body: { on: true } });
    await setCycleCoach(request);
    expect(calls).toEqual([{ name: 'set_cycle_coach', args: { cycle_id: 'cycle-1', coach: true } }]);
  });

  it('gives a page the band and nothing else the database sent', async () => {
    expect(
      await coachMeter(asked({ answer: { day: '2026-12-11', band: 3, serviceLimitReached: true, turns: 41 } }).request),
    ).toEqual({ band: 3, serviceLimitReached: true });
    expect(await coachMeter(asked({ answer: { band: null } }).request)).toEqual({ band: null, serviceLimitReached: false });
    expect(await coachMeter(asked({ answer: { band: 17 } }).request)).toEqual({ band: null, serviceLimitReached: false });
  });

  it('sends yes or no', async () => {
    const { request, calls } = asked({ body: { useful: true } });
    expect(await coachUseful(request)).toBeNull();
    expect(calls).toEqual([{ name: 'coach_useful', args: { cycle_id: 'cycle-1', useful: true } }]);
  });

  it('sends a turn to the function with the organisation and the cycle, and never through the database', async () => {
    const sent: { url: string; body: Record<string, unknown> }[] = [];
    const fetch = (async (url: string, init: RequestInit) => {
      sent.push({ url, body: JSON.parse(String(init.body)) });
      return new Response(
        JSON.stringify({
          kind: 'REPLY',
          said: 'Why the gap?',
          reply: { text: 'A difference in view.', figures: [], quotes: [], ask: null, fixed: null },
          signature: 's',
          partial: false,
        }),
        { status: 200 },
      );
    }) as unknown as typeof globalThis.fetch;
    const { request, calls } = asked({ body: { message: ' Why the gap? ', choice: null, history: [] }, fetch });
    const turn = await coachTurn(request);
    expect(turn).toMatchObject({ kind: 'REPLY', said: 'Why the gap?' });
    expect(calls).toEqual([]);
    expect(sent).toEqual([
      {
        url: 'https://project.example/functions/v1/coach',
        body: { ws: 'ws-1', cycleId: 'cycle-1', message: 'Why the gap?', choice: null, history: [] },
      },
    ]);
  });

  it.each([
    ['both a message and a choice', { message: 'x', choice: 'GAPS', history: [] }],
    ['neither', { history: [] }],
    ['an empty message', { message: '   ', history: [] }],
    ['a message over the limit', { message: 'x'.repeat(601), history: [] }],
    ['a history that is not one', { message: 'x', history: [{ role: 'coach', reply: 'text', signature: 's' }] }],
    ['a history over the limit', { message: 'x', history: Array(13).fill({ role: 'reader', text: 'x' }) }],
  ])('sends nothing for %s', async (_name, body) => {
    let sent = 0;
    const fetch = (async () => {
      sent += 1;
      return new Response('{}');
    }) as unknown as typeof globalThis.fetch;
    expect(await coachTurn(asked({ body, fetch }).request)).toEqual({ kind: 'REFUSED', code: 'COACH_BAD_REQUEST' });
    expect(sent).toBe(0);
  });
});
