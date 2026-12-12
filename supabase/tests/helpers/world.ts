// The scene most tests play in: two workspaces and the nine personas of the
// attack suite. Built through the real functions, so that the byte counters
// and the audit trail are what the product would have left.
import { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { closeDb, loosen, pool, sql, type Row } from './db.ts';
import { ok } from './expect.ts';
import { account, address, type AccountOptions, type Persona } from './personas.ts';
import { declaration } from './singapore.ts';

export { declaration };

export interface Workspace {
  id: string;
  name: string;
  /** The label of the organisation's address. */
  slug: string;
  owner: Persona;
}

/** A fresh address for an organisation: a slug nobody else in the database has. */
export function slug(label = 'org'): string {
  const word = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 18) || 'org';
  return `${word}-${randomBytes(5).toString('hex')}`;
}

/** Registers what every test file needs: loosened limits before, the pool closed after. */
export function suite(): void {
  before(async () => {
    await loosen();
  });
  after(async () => {
    await closeDb();
  });
}

/** A new workspace created by a new verified account, its first super administrator. */
export async function workspace(
  label = 'acme',
  ownerOptions: AccountOptions = {},
): Promise<Workspace> {
  const owner = await account({ label: `${label}-owner`, ...ownerOptions });
  const name = `${label} ${owner.email.split('.')[1].split('@')[0]}`;
  const made = await ok(owner, 'create_workspace', { name, slug: slug(label), declaration: declaration() });
  assert.equal(made.role, 'SUPER_ADMIN');
  const me = await ok(owner, 'me', { ws: made.id });
  owner.personId = me.id;
  return { id: made.id, name, slug: made.slug, owner };
}

/** The identifiers of the three levels every organisation had before it could name its own. */
export interface ThreeLevels {
  DIVISION: string;
  BRANCH: string;
  UNIT: string;
}

const threeLevelsOf = new Map<string, ThreeLevels>();

/**
 * Gives a workspace the structure every organisation had before 0090:
 * Division, Branch, Unit, with the Division written beside a name. Saved
 * once a workspace, through the real function, so the bytes and the trail
 * are the product's.
 */
export async function threeLevels(ws: Workspace): Promise<ThreeLevels> {
  const held = threeLevelsOf.get(ws.id);
  if (held) {
    return held;
  }
  const saved = await ok(ws.owner, 'save_org_levels', {
    ws: ws.id,
    edit_counter: 0,
    body: JSON.stringify({
      levels: [
        { id: null, singular: 'Division', plural: 'Divisions' },
        { id: null, singular: 'Branch', plural: 'Branches' },
        { id: null, singular: 'Unit', plural: 'Units' },
      ],
    }),
  });
  const [DIVISION, BRANCH, UNIT] = saved.levels.map((level: Row) => level.id);
  const made = { DIVISION, BRANCH, UNIT };
  threeLevelsOf.set(ws.id, made);
  return made;
}

/** The three levels of a workspace that already has them; for a body built where nothing can wait. */
export function heldLevels(ws: Workspace): ThreeLevels {
  const held = threeLevelsOf.get(ws.id);
  assert.ok(held, `threeLevels(${ws.name}) first`);
  return held;
}

/** A new workspace with the three levels of before already saved. */
export async function structured(label = 'acme'): Promise<Workspace> {
  const made = await workspace(label);
  await threeLevels(made);
  return made;
}

/**
 * The body of save_org_unit written in the old words: `level: 'BRANCH'`
 * becomes the `levelId` of the workspace's Branch level.
 */
export async function placed(ws: Workspace, body: Row): Promise<Row> {
  if (typeof body.level !== 'string' || !['DIVISION', 'BRANCH', 'UNIT'].includes(body.level)) {
    return body;
  }
  const { level, ...rest } = body;
  return { levelId: (await threeLevels(ws))[level as keyof ThreeLevels], ...rest };
}

let usernames = 0;

/** The body of create_person for an invented person. */
export function personBody(role: string, extra: Row = {}): Row {
  usernames += 1;
  const label = String(role).toLowerCase().replace('_', '');
  return {
    username: `${label}.${usernames}.${Date.now() % 100000}`,
    displayName: `${label} ${usernames}`,
    email: address(label),
    role,
    ...extra,
  };
}

/** Adds a pending person as an administrator of the workspace. Returns the person. */
export async function invite(
  ws: Workspace,
  role = 'STAFF',
  extra: Row = {},
  by: Persona = ws.owner,
): Promise<Row> {
  const made = await ok(by, 'create_person', {
    ws: ws.id,
    body: JSON.stringify(personBody(role, extra)),
  });
  return made.person;
}

/** Adds a person and has a new Google account with that address accept. */
export async function member(
  ws: Workspace,
  role = 'STAFF',
  extra: Row = {},
  by: Persona = ws.owner,
): Promise<Persona> {
  const person = await invite(ws, role, extra, by);
  const persona = await account({
    label: String(role).toLowerCase().replace('_', ''),
    email: person.email,
  });
  await ok(persona, 'accept_invitation', { invitation_id: person.id });
  persona.personId = person.id;
  return persona;
}

export interface World {
  A: Workspace;
  B: Workspace;
  superA: Persona;
  hrA: Persona;
  managerA: Persona;
  staffA: Persona;
  superB: Persona;
  /** Added to A, has an account, has not accepted. */
  invited: Persona;
  /** Signed in, member of nothing, invited by nobody. */
  stranger: Persona;
  /** A second Google account of the human who is A's HR administrator. */
  hrSecond: Persona;
  /** No token at all. */
  nobody: null;
}

export async function world(): Promise<World> {
  const A = await workspace('alpha');
  const B = await workspace('beta');
  const hrA = await member(A, 'HR_ADMIN');
  const managerA = await member(A, 'MANAGER');
  const staffA = await member(A, 'STAFF', { managerId: managerA.personId });
  const pending = await invite(A, 'STAFF');
  const invited = await account({ label: 'invited', email: pending.email });
  invited.personId = pending.id;
  const stranger = await account({ label: 'stranger' });
  const hrSecond = await account({ label: 'hr-second' });
  return {
    A,
    B,
    superA: A.owner,
    hrA,
    managerA,
    staffA,
    superB: B.owner,
    invited,
    stranger,
    hrSecond,
    nobody: null,
  };
}

/**
 * Calls a function of api as a persona inside the database, without the Data
 * API: the role and the token claims are set as the Data API sets them. For
 * filling a workspace quickly; the gate does not run, so nothing is counted.
 */
export async function direct(
  persona: Persona,
  name: string,
  args: unknown[],
): Promise<any> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({
        sub: persona.userId,
        role: 'authenticated',
        session_id: persona.sessionId,
      }),
    ]);
    await client.query('set local role authenticated');
    const marks = args.map((_, at) => `$${at + 1}`).join(', ');
    const { rows } = await client.query(
      `select api.${name}(${marks}) as answer`,
      args,
    );
    await client.query('commit');
    return rows[0].answer;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * A call of a function of api inside a transaction the test keeps open, for
 * the cases where two calls must overlap. `commit` ends it.
 */
export async function openCall(
  persona: Persona,
  name: string,
  args: unknown[],
): Promise<{ answer: Promise<any>; commit: () => Promise<void> }> {
  const client = await pool.connect();
  await client.query('begin');
  await client.query(`select set_config('request.jwt.claims', $1, true)`, [
    JSON.stringify({
      sub: persona.userId,
      role: 'authenticated',
      session_id: persona.sessionId,
    }),
  ]);
  await client.query('set local role authenticated');
  const marks = args.map((_, at) => `$${at + 1}`).join(', ');
  const answer = client
    .query(`select api.${name}(${marks}) as answer`, args)
    .then(({ rows }: any) => rows[0].answer);
  return {
    answer,
    commit: async () => {
      await answer.catch(() => undefined);
      await client.query('commit');
      client.release();
    },
  };
}

/** Waits until some call of the function is waiting for a lock another transaction holds. */
export async function untilBlocked(name: string): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const [row] = await sql(
      `select count(*) as n from pg_stat_activity
       where wait_event_type = 'Lock' and query like $1`,
      [`select api.${name}(%`],
    );
    if (row.n > 0) {
      return;
    }
    await new Promise((done) => setTimeout(done, 10));
  }
  throw new Error(`no call of ${name} came to wait for a lock`);
}

export { sql };

/**
 * The base64 of something that starts like a PNG of the given size in pixels
 * and is `bytes` long: the signature, the first chunk, then padding. Enough
 * for the checks of the database, which reads the header and decodes nothing.
 */
export function png(width = 64, height = 64, bytes = 200): string {
  // Random padding, as a real picture does not compress.
  const picture = randomBytes(Math.max(bytes, 33));
  Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(picture, 0);
  picture.writeUInt32BE(width, 16);
  picture.writeUInt32BE(height, 20);
  return picture.toString('base64');
}

// ─── For the attack suite ──────────────────────────────────────────────────

export interface Rpc {
  name: string;
  args: { name: string; type: string; optional: boolean }[];
  kind: string;
  maxBodyBytes: number;
  anon: boolean;
}

/** Every function of api, from the generated catalogue the client is built on. */
export function functions(): Rpc[] {
  const file = new URL('../../rpc.json', import.meta.url);
  return JSON.parse(readFileSync(file, 'utf8')).functions;
}

/**
 * Arguments for a call of a function that would do real work if the caller
 * were let in: every argument is filled from `values`, by its name.
 */
const NOTHING = '00000000-0000-4000-8000-00000000dead';

export function argsFor(rpc: Rpc, values: Row): Row {
  const fallback: Row = {
    body: '{}', filter: '{}', role: 'STAFF', edit_counter: 0, version: null,
    name: 'Taken Over', slug: 'taken-over', include_declined: true, png_base64: png(),
    // The domain: identifiers default to ones that name nothing.
    survey_id: NOTHING, version_id: NOTHING, template_id: NOTHING, cycle_id: NOTHING,
    assignment_id: NOTHING, ratee_id: NOTHING, level_id: NOTHING, released: true, canonical_text: '{}', definition: '{}', people: '[]',
    assignment_rows: '[]', answers: '[]', save_counter: 0, confirmed: '[]', confirm_name: 'x',
    checked_survey_version_id: null,
    declaration: declaration(), purpose: 'DEVELOPMENT', id: NOTHING,
    // The coach.
    proof: '', provider: 'groq', model: 'none', prompt_hash: '', tokens: 1, retry_of: null, reservation: NOTHING, coach: true, useful: true,
  };
  return Object.fromEntries(
    rpc.args.map((arg) => [arg.name, arg.name in values ? values[arg.name] : fallback[arg.name]]),
  );
}

const WORKSPACE_TABLES = [
  'people', 'org_units', 'org_levels', 'org_structures', 'workspace_settings', 'workspace_logos',
  'workspace_usage', 'audit_logs', 'surveys', 'survey_versions', 'report_templates',
  'report_template_versions', 'cycles', 'cycle_rater_groups', 'cycle_ratees', 'assignments',
  'responses', 'result_groups', 'result_cells', 'workspace_data_protection', 'data_requests',
];

/** A digest of everything a workspace holds, to show that a run of attacks changed nothing. */
export async function snapshot(ws: string): Promise<string> {
  const parts: string[] = [];
  for (const table of WORKSPACE_TABLES) {
    const [row] = await sql(
      `select md5(coalesce(string_agg(to_jsonb(t)::text, '|' order by to_jsonb(t)::text), '')) as digest
       from app.${table} t where t.workspace_id = $1`,
      [ws],
    );
    parts.push(`${table}:${row.digest}`);
  }
  const [declined] = await sql(
    `select count(*) as n from app.declined_invitations d
     join app.people p on p.id = d.person_id where p.workspace_id = $1`,
    [ws],
  );
  parts.push(`declined:${declined.n}`);
  const [own] = await sql('select md5(to_jsonb(w)::text) as digest from app.workspaces w where w.id = $1', [ws]);
  parts.push(`workspaces:${own?.digest}`);
  return parts.join(' ');
}
