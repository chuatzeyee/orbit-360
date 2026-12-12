// The coach on this machine, for the web app in development.
//   node tools/coach/serve.mjs      (npm run coach:serve, after npm run db:up)
// Serves POST http://127.0.0.1:3313/functions/v1/coach (ORBIT_COACH_PORT)
// with the same handler the Edge Function runs, against the local harness.
// With no ORBIT_COACH_KEY the model is the stand-in of fake-provider.mjs and
// nothing leaves the machine; with one, the real provider is called. The
// proof and the signing secret are made here and kept in memory. The local
// database is told the coach is evaluated and open to every organisation;
// stopping the server switches it off again. Never run against a hosted project.
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { handle } from '../../supabase/functions/coach/handler.ts';
import { promptHash } from '../../supabase/functions/coach/prompt.ts';
import { connect, restUrl } from '../db/local.mjs';
import { fakeProvider, GROQ_URL } from './fake-provider.mjs';

const PORT = Number(process.env.ORBIT_COACH_PORT ?? 3313);
const KEY = process.env.ORBIT_COACH_KEY?.trim() || null;
const MODEL = process.env.ORBIT_COACH_MODEL?.trim() || 'openai/gpt-oss-120b';
const BASE = 'http://orbit.local';
const proof = randomBytes(32).toString('hex');
const fake = fakeProvider();

const db = await connect();
await db.query(`select app.coach_set_provider('groq', $1, $2, $3, $4)`, [
  KEY ? 'Groq' : 'the stand-in model', KEY ? 'the United States' : 'this machine only',
  KEY ? 'Groq does not keep them, except that it may hold a request for up to 30 days to investigate a fault or abuse, or longer where the law requires it to' : 'The stand-in keeps nothing after it has answered', MODEL,
]);
await db.query('select app.coach_set_proof($1)', [proof]);
await db.query(`select app.coach_set_evaluated('groq', $1, $2)`, [MODEL, await promptHash()]);
await db.query('select app.coach_enable(true)');
await db.query('select app.coach_open_to_all(true)');

const deps = {
  supabaseUrl: BASE, provider: 'groq', model: MODEL, key: KEY ?? 'not-a-key', account: null,
  signing: randomBytes(32).toString('hex'), proof, local: true,
  random: (bytes) => new Uint8Array(randomBytes(bytes)),
  log: (line) => console.error(line),
  timeoutMs: 20000,
  fetch: (url, init) => {
    const address = String(url);
    if (address.startsWith(`${BASE}/rest/v1/rpc/`)) {
      return fetch(`${restUrl()}/rpc/${address.slice(`${BASE}/rest/v1/rpc/`.length)}`, init);
    }
    if (address === GROQ_URL) {
      return KEY ? fetch(address, init) : fake(address, init);
    }
    throw new Error('an address the coach should not call');
  },
};

const server = createServer(async (request, response) => {
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 200000) {
        response.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const headers = new Headers();
    for (const [name, value] of Object.entries(request.headers)) {
      if (typeof value === 'string') headers.set(name, value);
    }
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'OPTIONS';
    if (new URL(request.url ?? '/', BASE).pathname !== '/functions/v1/coach') {
      response.writeHead(404).end();
      return;
    }
    const answer = await handle(
      new Request(`${BASE}/functions/v1/coach`, { method: request.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined }),
      deps,
    );
    response.writeHead(answer.status, Object.fromEntries(answer.headers));
    response.end(Buffer.from(await answer.arrayBuffer()));
  } catch {
    response.writeHead(500).end();
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`The coach is on http://127.0.0.1:${PORT}/functions/v1/coach (${KEY ? 'the real provider' : 'the stand-in model, nothing leaves this machine'}).`);
});

let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    if (stopping) return;
    stopping = true;
    server.close();
    try {
      await db.query('select app.coach_enable(false)');
      await db.query('select app.coach_open_to_all(false)');
    } finally {
      await db.end();
      process.exit(0);
    }
  });
}
