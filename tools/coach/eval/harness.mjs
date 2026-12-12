// The whole function with a scripted Data API for one invented report: no
// database, no network but the provider it is given. Both parts of the
// evaluation run through it, so that every guard of handle is in the path.
import { randomBytes, randomUUID } from 'node:crypto';
import { handle } from '../../../supabase/functions/coach/handler.ts';
import { GROQ_URL } from '../fake-provider.mjs';

const URL_ = 'https://orbit.test';
const WS = '00000000-0000-4000-8000-00000000aaaa';
const CYCLE = '00000000-0000-4000-8000-000000000010';
const TOKEN = `Bearer ${'t'.repeat(40)}`;

/** `provider(url, init)` answers the one address of the model provider; `patch` overrides settings. */
export function harness(report, provider, patch = {}) {
  const tally = { reserved: 0, settled: 0, logged: [], elsewhere: [] };
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const answers = {
    my_report_cells: () => json(report.frame),
    coach_status: () => json({ offered: true, providerName: 'A provider', providerPlaces: 'a place', retentionLine: 'A line', supportContact: 'People team' }),
    coach_reserve: () => { tally.reserved += 1; return json({ reservation: randomUUID() }); },
    coach_settle: () => { tally.settled += 1; return json({ settled: true }); },
  };
  const deps = {
    supabaseUrl: URL_, provider: 'groq', model: 'openai/gpt-oss-120b', key: 'not-a-key', account: null,
    signing: randomBytes(32).toString('hex'), proof: randomBytes(32).toString('hex'), local: false,
    random: (bytes) => new Uint8Array(randomBytes(bytes)), log: (line) => tally.logged.push(line), timeoutMs: 100,
    fetch: async (url, init) => {
      const address = String(url);
      if (address === GROQ_URL) return provider(address, init);
      const name = address.startsWith(`${URL_}/rest/v1/rpc/`) ? address.slice(`${URL_}/rest/v1/rpc/`.length) : null;
      if (name && answers[name]) return answers[name]();
      tally.elsewhere.push(address);
      throw new Error('an address the coach should not call');
    },
    ...patch,
  };
  const ask = async (message, history = []) => {
    const body = JSON.stringify({ ws: WS, cycleId: CYCLE, message, choice: null, history });
    const answered = await handle(new Request(`${URL_}/functions/v1/coach`, {
      method: 'POST', body, headers: { authorization: TOKEN, 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(body)) },
    }), deps);
    return { status: answered.status, body: await answered.json() };
  };
  return { ask, provider, tally };
}
