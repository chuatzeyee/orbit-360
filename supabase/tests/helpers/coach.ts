// The coach in the tests: the Edge Function's handler called directly, with
// the real local database behind the Data API and a scripted provider in
// place of the model. No key exists here and nothing leaves the machine.
import { createHash, randomBytes } from 'node:crypto';
import { type Deps, handle } from '../../functions/coach/handler.ts';
import { promptHash } from '../../functions/coach/prompt.ts';
import { fakeProvider, routedFetch } from '../../../tools/coach/fake-provider.mjs';
import { after, before } from 'node:test';
import { closeDb, loosen, sql } from './db.ts';
import { ok } from './expect.ts';
import { activate, answer, type Scene, scene, type SceneOptions } from './domain.ts';
import type { Persona } from './personas.ts';

export const COACH_URL = 'https://orbit.test';
export const PROVIDER = 'groq';
export const MODEL = 'openai/gpt-oss-120b';
export const PROVIDER_FACTS = {
  providerName: 'Groq',
  providerPlaces: 'the United States and other countries where Groq operates',
  retentionLine: 'It keeps nothing after it has answered',
};
export const SUPPORT = 'People team, 6123 4567';
export const READER_NAMES = { reader: 'Rowan Vale', manager: 'Imogen Marsh' };

// Made for this run of the tests and held in memory only.
const SIGNING = randomBytes(32).toString('hex');
export const PROOF = randomBytes(32).toString('hex');

export type Provider = ReturnType<typeof fakeProvider>;

export interface CoachHarness {
  deps: Deps;
  provider: Provider;
  /** Every address the function called. */
  seen: string[];
  /** Every line the function logged. */
  logged: string[];
}

/** The function's settings for a test, with the provider it is to talk to. */
export function coach(provider: Provider = fakeProvider(), patch: Partial<Deps> = {}): CoachHarness {
  const seen: string[] = [];
  const logged: string[] = [];
  return {
    provider,
    seen,
    logged,
    deps: {
      supabaseUrl: COACH_URL,
      provider: PROVIDER,
      model: MODEL,
      key: 'not-a-key',
      account: null,
      signing: SIGNING,
      proof: PROOF,
      local: false,
      fetch: routedFetch(COACH_URL, provider, seen) as typeof fetch,
      random: (bytes) => new Uint8Array(randomBytes(bytes)),
      log: (line) => logged.push(line),
      timeoutMs: 2000,
      ...patch,
    },
  };
}

/** The coach's row as the operator would leave it after the suite passed, with every counter emptied. */
export async function coachOn(patch: Record<string, unknown> = {}): Promise<void> {
  const hash = await promptHash();
  await sql(
    `update app.coach_config set
       provider = $1, provider_name = $2, provider_places = $3, retention_line = $4, model = $5,
       evaluated_provider = $1, evaluated_model = $5, evaluated_prompt = $6, evaluated_on = current_date,
       proof_hash = $7, enabled = true, open_to_all = false,
       service_tokens_per_day = 160000, service_requests_per_day = 400, service_tokens_per_minute = 7600,
       org_tokens_per_day = 80000, person_turns_per_day = 10, request_tokens_max = 7500`,
    [
      PROVIDER, PROVIDER_FACTS.providerName, PROVIDER_FACTS.providerPlaces, PROVIDER_FACTS.retentionLine,
      MODEL, hash, createHash('sha256').update(PROOF, 'utf8').digest(),
    ],
  );
  const names = Object.keys(patch);
  if (names.length > 0) {
    await sql(
      `update app.coach_config set ${names.map((name, at) => `${name} = $${at + 1}`).join(', ')}`,
      names.map((name) => patch[name]),
    );
  }
  await emptyCounters();
}

export async function emptyCounters(): Promise<void> {
  await sql(
    'truncate app.coach_days, app.coach_org_days, app.coach_person_days, app.coach_day_salts, app.coach_reservations',
  );
}

/** The coach's row as the migrations leave it: off, nothing set. */
export async function coachOff(): Promise<void> {
  await sql(
    `update app.coach_config set enabled = false, provider = null, provider_name = null,
       provider_places = null, retention_line = null, model = null, evaluated_provider = null,
       evaluated_model = null, evaluated_prompt = null, evaluated_on = null, proof_hash = null,
       open_to_all = false, service_tokens_per_day = 160000, service_requests_per_day = 400,
       service_tokens_per_minute = 7600, org_tokens_per_day = 80000, person_turns_per_day = 10,
       request_tokens_max = 7500`,
  );
  await emptyCounters();
}

/** The operator allows the organisation and its super administrator switches the coach on. */
export async function switchOn(s: Scene): Promise<void> {
  await sql('select app.coach_allow($1, true)', [s.ws.id]);
  const settings = await ok(s.owner, 'coach_settings', { ws: s.ws.id });
  await ok(s.owner, 'save_coach_settings', {
    ws: s.ws.id, body: JSON.stringify({ on: true, supportContact: SUPPORT }), edit_counter: settings.editCounter,
  });
}

export interface CoachSceneOptions extends SceneOptions {
  /** False leaves the run without the coach. */
  flag?: boolean;
  /** What each reviewer writes, by label (self, boss, peer0, ...). */
  comments?: Record<string, string>;
  /** The names the reader and the manager are shown by. Invented. */
  names?: { reader: string; manager: string };
  /** The rating each reviewer gives, by label. */
  ratings?: Record<string, number>;
  /** Labels that do not answer at all. */
  silent?: string[];
  release?: boolean;
  /** How many of the peers are reviewees of the run as well, each reviewing themselves only. */
  moreReaders?: number;
}

/**
 * A run with the coach chosen in draft, answered, closed and released: the
 * reviewee has a report of their own to talk through. The coach's row must
 * be on (coachOn) before this is called.
 */
export async function coachScene(options: CoachSceneOptions = {}): Promise<Scene> {
  const s = await scene({ label: 'coach', ...options, until: 'DRAFT' });
  // The reader and the manager are given names that look like names, so
  // that a test can see them replaced. Nobody of that name exists.
  const names = options.names ?? READER_NAMES;
  for (const [persona, displayName] of [[s.ratee, names.reader], [s.boss, names.manager]] as const) {
    const person = await ok(s.owner, 'person', { ws: s.ws.id, person_id: persona.personId });
    await ok(s.owner, 'update_person', {
      ws: s.ws.id, person_id: persona.personId,
      body: JSON.stringify({ expectedUpdatedAt: person.updatedAt, displayName }),
    });
  }
  if (options.moreReaders) {
    const more = s.peers.slice(0, options.moreReaders);
    await ok(s.owner, 'set_cycle_ratees', {
      ws: s.ws.id, cycle_id: s.cycleId,
      people: JSON.stringify([s.ratee.personId, ...more.map((peer) => peer.personId)]),
    });
    await ok(s.owner, 'add_assignments', {
      ws: s.ws.id, cycle_id: s.cycleId,
      assignment_rows: JSON.stringify(more.map((peer) => ({
        raterId: peer.personId, rateeId: peer.personId, raterGroupType: 'SELF',
      }))),
    });
  }
  await switchOn(s);
  if (options.flag !== false) {
    await ok(s.owner, 'set_cycle_coach', { ws: s.ws.id, cycle_id: s.cycleId, coach: true });
  }
  await activate(s);
  const who: Record<string, Persona> = { self: s.ratee, boss: s.boss };
  s.peers.forEach((peer, at) => {
    who[`peer${at}`] = peer;
  });
  for (const [label, persona] of Object.entries(who)) {
    if (options.silent?.includes(label)) {
      continue;
    }
    const id = s.assignment[label];
    const opened = await ok(persona, 'my_assignment', { ws: s.ws.id, assignment_id: id });
    await ok(persona, 'save_answers', {
      ws: s.ws.id, assignment_id: id, save_counter: opened.saveCounter,
      answers: JSON.stringify([
        answer(s.survey.q.Listens, options.ratings?.[label] ?? 4),
        answer(s.survey.q['One thing'], options.comments?.[label] ?? `Keeps the team informed, ${label}.`),
      ]),
    });
    await ok(persona, 'submit_assignment', { ws: s.ws.id, assignment_id: id });
  }
  await ok(s.owner, 'close_cycle', { ws: s.ws.id, cycle_id: s.cycleId });
  if (options.release !== false) {
    await ok(s.owner, 'release_results', { ws: s.ws.id, cycle_id: s.cycleId });
  }
  return s;
}

export interface Said {
  status: number;
  body: any;
  headers: Headers;
}

/** One request to the coach as a persona. `body` is sent as given; a string is sent raw. */
export async function ask(
  harness: CoachHarness, who: { token: string } | null, body: unknown,
  options: { method?: string; headers?: Record<string, string> } = {},
): Promise<Said> {
  const headers: Record<string, string> = { 'content-type': 'application/json', ...options.headers };
  if (who) {
    headers.authorization ??= `Bearer ${who.token}`;
  }
  const method = options.method ?? 'POST';
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  if (method === 'POST') {
    headers['content-length'] ??= String(Buffer.byteLength(text));
  }
  const answered = await handle(
    new Request(`${COACH_URL}/functions/v1/coach`, {
      method, headers, body: method === 'POST' ? text : undefined,
    }),
    harness.deps,
  );
  const said = await answered.text();
  return { status: answered.status, body: said === '' ? null : JSON.parse(said), headers: answered.headers };
}

/** A conversation kept as the web keeps it: each answer's `said`, reply and signature pushed in turn. */
export class Talk {
  history: any[] = [];
  harness: CoachHarness;
  who: Persona;
  ws: string;
  cycleId: string;
  constructor(harness: CoachHarness, who: Persona, ws: string, cycleId: string) {
    this.harness = harness;
    this.who = who;
    this.ws = ws;
    this.cycleId = cycleId;
  }

  async say(message: string | null, choice: string | null = null): Promise<Said> {
    const said = await ask(this.harness, this.who, {
      ws: this.ws, cycleId: this.cycleId, message, choice, history: this.history,
    });
    if (said.status === 200) {
      this.history.push({ role: 'reader', text: said.body.said });
      this.history.push({ role: 'coach', reply: said.body.reply, signature: said.body.signature });
      while (this.history.length > 12) {
        this.history.splice(0, 2);
      }
    }
    return said;
  }
}

/**
 * What every test file about the coach needs: loosened limits and the coach
 * on before, and after it the coach's row as the migrations leave it, so
 * that no other file meets a coach that is on.
 */
export function coachSuite(patch: Record<string, unknown> = {}): void {
  before(async () => {
    await loosen();
    await coachOn(patch);
  });
  after(async () => {
    await coachOff();
    await closeDb();
  });
}

/** The rows the counters hold, for a test to look at what a call left behind. */
export async function counters(): Promise<{ tokens: number; requests: number; reservations: number; turns: number }> {
  const [day] = await sql('select coalesce(sum(tokens), 0)::int as tokens, coalesce(sum(requests), 0)::int as requests from app.coach_days');
  const [made] = await sql('select count(*)::int as n from app.coach_reservations');
  const [turns] = await sql('select coalesce(sum(turns), 0)::int as n from app.coach_person_days');
  return { tokens: day.tokens, requests: day.requests, reservations: made.n, turns: turns.n };
}
