// What the tests say over and over, said once.
import assert from 'node:assert/strict';
import { one, sql, type Row } from './db.ts';
import { call, type Answer, type Caller, type CallOptions } from './rest.ts';

let statuses: Map<string, number> | undefined;

async function statusOf(code: string): Promise<number | undefined> {
  statuses ??= new Map(
    (await sql('select code, status from app.error_status')).map((row) => [
      row.code,
      row.status,
    ]),
  );
  return statuses.get(code);
}

const shown = (answer: Answer): string =>
  `HTTP ${answer.status} ${JSON.stringify(answer.body)?.slice(0, 400)}`;

/** The call succeeds; its answer is returned. */
export async function ok(
  who: Caller,
  name: string,
  args: Record<string, unknown> = {},
  options: CallOptions = {},
): Promise<any> {
  const answer = await call(who, name, args, options);
  assert.equal(answer.status, 200, `${name} should succeed: ${shown(answer)}`);
  return answer.body;
}

/**
 * The call is refused by the function with this code, and the HTTP status is
 * the one the code has in app.error_status. Returns the refusal's details.
 */
export async function refused(
  who: Caller,
  name: string,
  args: Record<string, unknown>,
  code: string,
  options: CallOptions = {},
): Promise<any> {
  const answer = await call(who, name, args, options);
  assert.equal(
    answer.body?.code,
    code,
    `${name} should be refused as ${code}: ${shown(answer)}`,
  );
  assert.equal(answer.status, await statusOf(code), `${code} has its own status`);
  assert.equal(typeof answer.body.message, 'string');
  assert.equal(answer.body.hint, answer.body.message);
  return answer.body.details;
}

/** The call is stopped before the function, by the gate or the Data API, with this status. */
export async function stopped(
  who: Caller,
  name: string,
  args: Record<string, unknown>,
  status: number,
  options: CallOptions = {},
): Promise<Answer> {
  const answer = await call(who, name, args, options);
  assert.equal(answer.status, status, `${name} should be stopped: ${shown(answer)}`);
  return answer;
}

/** The audit rows of a workspace, oldest first. */
export function trail(ws: string): Promise<Row[]> {
  return sql(
    `select seq, action, entity_type, entity_id, entity_label, facts,
            actor_person_id, actor_user_id
     from app.audit_logs where workspace_id = $1 order by seq`,
    [ws],
  );
}

/** The newest audit row of a workspace. */
export async function lastAudit(ws: string): Promise<Row> {
  const rows = await trail(ws);
  return rows[rows.length - 1];
}

/**
 * The counter of a workspace equals what its tables add up to, and the audit
 * numbers run 1, 2, 3 with none missing: no function forgot to charge, to
 * give back or to number.
 */
export async function assertCounted(ws: string): Promise<void> {
  const row = await one(
    `select u.used_bytes, app.counted_bytes(u.workspace_id) as counted,
            u.audit_seq,
            (select count(*) from app.audit_logs a where a.workspace_id = u.workspace_id) as audit_rows,
            (select max(seq) from app.audit_logs a where a.workspace_id = u.workspace_id) as last_seq
     from app.workspace_usage u where u.workspace_id = $1`,
    [ws],
  );
  assert.ok(row, 'the workspace has a usage row');
  assert.equal(row.used_bytes, row.counted, 'used_bytes equals the recount');
  assert.equal(row.audit_seq, row.audit_rows, 'no audit number is missing');
  assert.equal(row.audit_seq, row.last_seq ?? 0);
}

/** How many faults (errors that were not refusals of ours) the database has recorded. */
export async function faultCount(): Promise<number> {
  return (await one('select count(*) as n from app.faults')).n;
}
