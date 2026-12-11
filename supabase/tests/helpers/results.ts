// The shared named cases of the anonymity wall (tools/db/cases), loaded into
// the local database. A case is written into the tables directly, as the
// owner of the database, because some of what a case holds no function would
// accept (an answer to a question that is not in the version, two manager
// responses): the rule must hold over whatever the tables hold. The run is
// then closed and read through the real functions.
import { readFileSync, readdirSync } from 'node:fs';
import { one, sql, type Row } from './db.ts';
import { canonical, sha256 } from './domain.ts';
import { newId } from './tokens.ts';
import type { Workspace } from './world.ts';

const CASES = new URL('../../../tools/db/cases/', import.meta.url);

export interface Case {
  name: string;
  about: string;
  minimum: number | null;
  templateMinimum: number | null;
  groups: string[];
  questions: any[];
  people: Record<string, { displayName: string; manager: string | null }>;
  ratees: string[];
  assignments: { rater: string; ratee: string; group: string; submitted: boolean; answers: any[][] }[];
  expected: {
    status: string;
    failureReason: string | null;
    excluded: number | null;
    ratees: { ratee: string; groups: any[]; cells: any[]; markers: any[] }[];
  };
}

/** Every case of the folder but the arithmetic, by name. */
export function cases(): Case[] {
  return readdirSync(CASES)
    .filter((file) => file.endsWith('.json') && file !== 'statistics.json' && file !== 'designs.json')
    .sort()
    .map((file) => JSON.parse(readFileSync(new URL(file, CASES), 'utf8')));
}

export function statisticsLists(): any[] {
  return JSON.parse(readFileSync(new URL('statistics.json', CASES), 'utf8')).lists;
}

export interface Loaded {
  ws: Workspace;
  cycleId: string;
  /** Person identifiers by the label the case gives them, and back. */
  id: Record<string, string>;
  label: Record<string, string>;
  assignmentIds: string[];
}

const ANONYMOUS = ['PEER', 'DIRECT_REPORT'];
const ORDER = ['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'];
let made = 0;

/** A report template of the workspace with this minimum for figures (null for none): the standard one otherwise. */
export async function templateWithMinimum(ws: Workspace, minimum: number | null): Promise<string> {
  const standard = await one(
    `select v.definition_text from app.report_template_versions v
     join app.report_templates t on t.id = v.template_id where t.is_standard`,
  );
  const parsed = JSON.parse(standard.definition_text);
  const definition = JSON.stringify({ ...parsed, minimums: { ...parsed.minimums, figures: minimum } });
  const templateId = newId();
  const versionId = newId();
  made += 1;
  await sql(
    `insert into app.report_templates (id, workspace_id, name, is_standard, created_by, state)
     values ($1, $2, $3, false, $4, 'PUBLISHED')`,
    [templateId, ws.id, `House ${made} ${Date.now()}`, ws.owner.personId],
  );
  await sql(
    `insert into app.report_template_versions
       (id, workspace_id, template_id, version_number, schema_version, definition_text, content_checksum,
        min_responses, shows_every_comment, published_by)
     values ($1, $2, $3, 1, 1, $4, encode(sha256(convert_to($4, 'UTF8')), 'hex'), $5, true, $6)`,
    [versionId, ws.id, templateId, definition, minimum, ws.owner.personId],
  );
  return versionId;
}

/**
 * Writes a case into a workspace as a run in progress: its people, its
 * questionnaire version, its groups, reviewees and assignments, and every
 * stored answer, submitted or only saved. `templateVersionId` binds a
 * template other than the one the case names.
 */
export async function load(ws: Workspace, c: Case, options: { templateVersionId?: string } = {}): Promise<Loaded> {
  made += 1;
  const tag = `${made}${Date.now() % 1000000}`;
  const labels = Object.keys(c.people);
  const id: Record<string, string> = Object.fromEntries(labels.map((label) => [label, newId()]));
  const label: Record<string, string> = Object.fromEntries(labels.map((each) => [id[each], each]));
  await sql(
    `insert into app.people (id, workspace_id, username, email, display_name, role, added_by)
     select p.id, $1, p.username, p.email, p.display_name, 'STAFF', $2
     from jsonb_to_recordset($3::jsonb) p(id uuid, username text, email text, display_name text)`,
    [ws.id, ws.owner.personId, JSON.stringify(labels.map((each) => ({
      id: id[each], username: `${each}.${tag}`, email: `${each}.${tag}@orbit.test`,
      display_name: c.people[each].displayName,
    })))],
  );
  await sql(
    `update app.people p set manager_id = m.manager
     from jsonb_to_recordset($1::jsonb) m(id uuid, manager uuid)
     where p.id = m.id`,
    [JSON.stringify(labels.filter((each) => c.people[each].manager).map((each) => ({
      id: id[each], manager: id[c.people[each].manager!],
    })))],
  );

  // The questionnaire: one section with the case's questions, frozen as a version.
  const definition = {
    title: `Case ${c.name} ${tag}`, description: null, displayMode: 'SEQUENTIAL',
    sections: [{ id: newId(), name: 'Everything', description: null, questions: c.questions }],
  };
  const text = canonical(definition);
  const surveyId = newId();
  const versionId = newId();
  await sql(
    `insert into app.surveys (id, workspace_id, status, title, draft, created_by, updated_by)
     values ($1, $2, 'PUBLISHED', $3, null, $4, $4)`,
    [surveyId, ws.id, definition.title, ws.owner.personId],
  );
  await sql(
    `insert into app.survey_versions
       (id, workspace_id, survey_id, version_number, canonical_text, checksum, question_count, text_question_count, published_by)
     values ($1, $2, $3, 1, $4, $5, $6, $7, $8)`,
    [versionId, ws.id, surveyId, text, sha256(text), c.questions.length,
      c.questions.filter((q) => q.type === 'TEXT').length, ws.owner.personId],
  );
  const templateVersionId = options.templateVersionId
    ?? (c.templateMinimum === null
      ? (await one('select v.id from app.report_template_versions v join app.report_templates t on t.id = v.template_id where t.is_standard')).id
      : await templateWithMinimum(ws, c.templateMinimum));

  // The run, set up as a draft and then started: the groups of a run are
  // fixed from its start, and the tables hold that.
  const cycleId = newId();
  await sql(
    `insert into app.cycles (id, workspace_id, name, start_date, end_date, survey_version_id, report_template_version_id, created_by)
     values ($1, $2, $3, current_date, current_date + 30, $4, $5, $6)`,
    [cycleId, ws.id, `${c.name} ${tag}`, versionId, templateVersionId, ws.owner.personId],
  );
  await sql(
    `insert into app.cycle_rater_groups (cycle_id, group_type, workspace_id, is_anonymous, min_responses)
     select $1, g, $2, g in ('PEER', 'DIRECT_REPORT'), case when g in ('PEER', 'DIRECT_REPORT') then $4::int end
     from unnest($3::text[]) g`,
    [cycleId, ws.id, c.groups, c.minimum ?? 3],
  );
  await sql(
    `insert into app.cycle_ratees (cycle_id, person_id, workspace_id) select $1, r, $2 from unnest($3::uuid[]) r`,
    [cycleId, ws.id, c.ratees.map((each) => id[each])],
  );
  const assignmentIds = c.assignments.map(() => newId());
  await sql(
    `insert into app.assignments (id, workspace_id, cycle_id, rater_id, ratee_id, rater_group_type, created_at)
     select a.id, $1, $2, a.rater, a.ratee, a.group_type, now() + a.n * interval '1 millisecond'
     from jsonb_to_recordset($3::jsonb) a(id uuid, rater uuid, ratee uuid, group_type text, n int)`,
    [ws.id, cycleId, JSON.stringify(c.assignments.map((a, n) => ({
      id: assignmentIds[n], rater: id[a.rater], ratee: id[a.ratee], group_type: a.group, n,
    })))],
  );
  await sql(
    `update app.cycles set status = 'ACTIVE', purpose = 'DEVELOPMENT', activated_at = now(), activated_by = $2 where id = $1`,
    [cycleId, ws.owner.personId],
  );
  await sql(
    `update app.assignments a
     set answerer_sub = 'case-' || a.rater_id, opened_at = now(), notice_seen_at = now(),
         status = case when s.submitted then 'SUBMITTED' else 'IN_PROGRESS' end,
         submitted_at = case when s.submitted then now() end
     from jsonb_to_recordset($1::jsonb) s(id uuid, submitted boolean)
     where a.id = s.id`,
    [JSON.stringify(c.assignments.map((a, n) => ({ id: assignmentIds[n], submitted: a.submitted })))],
  );
  const answers = c.assignments.flatMap((a, n) => a.answers.map(([question, number, comment, options]) => ({
    assignment: assignmentIds[n], question, number, comment, options,
  })));
  await sql(
    `insert into app.responses (assignment_id, question_id, workspace_id, numeric_value, text_value, selected_option_ids)
     select r.assignment, r.question, $1, r.number, r.comment, r.options
     from jsonb_to_recordset($2::jsonb) r(assignment uuid, question text, number int, comment text, options text)`,
    [ws.id, JSON.stringify(answers)],
  );
  // The rows were written past the functions that charge for them.
  await sql('update app.workspace_usage set used_bytes = app.counted_bytes(workspace_id) where workspace_id = $1', [ws.id]);
  return { ws, cycleId, id, label, assignmentIds };
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const place = (cell: any): string => `${ORDER.indexOf(cell.raterGroupType)}|${cell.questionId}`;

/** A report as api.report_cells returns it, in the words of a case: people by their labels, anonymous comments in the order of their text. */
export function inCaseWords(report: any, loaded: Loaded): { groups: any[]; cells: any[]; markers: any[] } {
  const minimumOf = (group: string) =>
    report.settings.find((each: any) => each.raterGroupType === group)?.minimum ?? null;
  const groups = report.results.groups.map((g: any) => ({
    raterGroupType: g.raterGroupType,
    outcome: g.outcome,
    responseCount: g.responseCount,
    attributedRater: g.attributedRater ? loaded.label[g.attributedRater.id] : null,
    minimum: minimumOf(g.raterGroupType),
  }));
  const cells = report.results.cells
    .map((cell: any) => ({
      ...cell,
      comments: cell.comments && ANONYMOUS.includes(cell.raterGroupType)
        ? [...cell.comments].sort(byText) : cell.comments,
    }))
    .sort((a: any, b: any) => byText(place(a), place(b)));
  return { groups, cells, markers: markersOf(report) };
}

/** A case's expectation for one reviewee, in the same order. */
export function expectedWords(expected: any): { groups: any[]; cells: any[]; markers: any[] } {
  return {
    groups: expected.groups,
    cells: [...expected.cells].sort((a: any, b: any) => byText(place(a), place(b))),
    markers: [...expected.markers].sort((a: any, b: any) => byText(place(a), place(b))),
  };
}

/**
 * What a report shows for every question and group, read from what the door
 * returned and nothing else: a released cell, or the marker in its place
 * (too few responses, too few answers, no answer).
 */
export function markersOf(report: any): any[] {
  const questions: string[] = JSON.parse(report.surveyVersion.canonicalText).sections
    .flatMap((section: any) => section.questions.map((q: any) => q.id));
  const markers: any[] = [];
  for (const setting of report.settings) {
    const group = report.results.groups.find((g: any) => g.raterGroupType === setting.raterGroupType);
    for (const questionId of questions) {
      const cell = report.results.cells.find(
        (each: any) => each.raterGroupType === setting.raterGroupType && each.questionId === questionId,
      );
      const key = { questionId, raterGroupType: setting.raterGroupType };
      if (group?.outcome === 'SHOWN' && cell && !cell.withheld && cell.answerCount > 0) {
        markers.push({ ...key, outcome: 'RELEASED' });
      } else if ('minimum' in setting) {
        markers.push({
          ...key, outcome: 'WITHHELD',
          reason: group?.outcome === 'SHOWN' ? 'TOO_FEW_ANSWERS' : 'TOO_FEW_RESPONSES',
          minimum: setting.minimum,
        });
      } else {
        markers.push({ ...key, outcome: 'NO_ANSWER' });
      }
    }
  }
  return markers.sort((a, b) => byText(place(a), place(b)));
}

/** The stored result rows of a run, as text, to compare two computations byte for byte. */
export async function storedResults(cycleId: string): Promise<string> {
  const groups = await sql(
    `select to_jsonb(g)::text as row from app.result_groups g where g.cycle_id = $1
     order by g.ratee_id, g.rater_group_type`, [cycleId],
  );
  const cells = await sql(
    `select to_jsonb(c)::text as row from app.result_cells c where c.cycle_id = $1
     order by c.ratee_id, c.question_id, c.rater_group_type`, [cycleId],
  );
  return [...groups, ...cells].map((each: Row) => each.row).join('\n');
}

// ─── A synthetic run, for timing ───────────────────────────────────────────

export interface Synthetic {
  cycleId: string;
  ratees: string[];
  assignments: number;
  answers: number;
  questions: number;
}

/**
 * A run in progress, written straight into the tables, in which every one of
 * `ratees` reviewees is reviewed by themselves, a manager, three peers and
 * three direct reports (eight reviewers), and every reviewer has answered
 * every one of `questions` questions and submitted. One question in ten is a
 * comment and one in ten a choice; the rest are ratings.
 */
export async function synthetic(ws: Workspace, ratees: number, questions: number): Promise<Synthetic> {
  made += 1;
  const tag = `${made}${Date.now() % 1000000}`;
  const people = Array.from({ length: ratees + 8 }, () => newId());
  await sql(
    `insert into app.people (id, workspace_id, username, email, display_name, role, added_by)
     select p.id::uuid, $1, 'synthetic.' || $3 || '.' || p.n, 'synthetic.' || $3 || '.' || p.n || '@orbit.test',
            'Synthetic ' || p.n, 'STAFF', $2
     from unnest($4::text[]) with ordinality p(id, n)`,
    [ws.id, ws.owner.personId, tag, people],
  );
  // Each person reports to the next, so every reviewee has a manager to record at close.
  await sql(
    `update app.people p set manager_id = m.manager::uuid
     from (select id, lead(id) over (order by n) as manager from unnest($1::text[]) with ordinality x(id, n)) m
     where p.id = m.id::uuid and m.manager is not null`,
    [people],
  );
  const list = Array.from({ length: questions }, (_, n) => {
    const common = {
      id: newId(), title: `Question ${n + 1}`, text: `How well does this person do thing ${n + 1}?`,
      selfText: null, category: `Category ${n % 6}`, isRequired: false,
    };
    if (n % 10 === 8) {
      return { ...common, type: 'TEXT' };
    }
    if (n % 10 === 9) {
      return {
        ...common, type: 'MCQ', allowsMultiple: false,
        options: ['A', 'B', 'C', 'D'].map((text) => ({ id: newId(), text })),
      };
    }
    return {
      ...common, type: 'RATING', ratingDisplay: 'NUMERIC',
      scale: { min: 1, max: 5, step: 1, minLabel: null, maxLabel: null },
    };
  });
  const definition = {
    title: `Synthetic ${tag}`, description: null, displayMode: 'ALL_AT_ONCE',
    sections: [{ id: newId(), name: 'Everything', description: null, questions: list }],
  };
  const text = canonical(definition);
  const surveyId = newId();
  const versionId = newId();
  const cycleId = newId();
  await sql(
    `insert into app.surveys (id, workspace_id, status, title, draft, created_by, updated_by)
     values ($1, $2, 'PUBLISHED', $3, null, $4, $4)`,
    [surveyId, ws.id, definition.title, ws.owner.personId],
  );
  await sql(
    `insert into app.survey_versions
       (id, workspace_id, survey_id, version_number, canonical_text, checksum, question_count, text_question_count, published_by)
     values ($1, $2, $3, 1, $4, $5, $6, $7, $8)`,
    [versionId, ws.id, surveyId, text, sha256(text), questions, list.filter((q) => q.type === 'TEXT').length, ws.owner.personId],
  );
  await sql(
    `insert into app.cycles (id, workspace_id, name, start_date, end_date, survey_version_id, report_template_version_id, created_by)
     select $1, $2, $3, current_date, current_date + 30, $4, v.id, $5
     from app.report_template_versions v join app.report_templates t on t.id = v.template_id where t.is_standard`,
    [cycleId, ws.id, `Synthetic ${tag}`, versionId, ws.owner.personId],
  );
  await sql(
    `insert into app.cycle_rater_groups (cycle_id, group_type, workspace_id, is_anonymous, min_responses)
     select $1, g, $2, g in ('PEER', 'DIRECT_REPORT'), case when g in ('PEER', 'DIRECT_REPORT') then 3 end
     from unnest(array['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT']) g`,
    [cycleId, ws.id],
  );
  const reviewees = people.slice(0, ratees);
  await sql(
    `insert into app.cycle_ratees (cycle_id, person_id, workspace_id) select $1, r::uuid, $2 from unnest($3::text[]) r`,
    [cycleId, ws.id, reviewees],
  );
  // Reviewee n is reviewed by n (self), n + 1 (manager), n + 2 to 4 (peers), n + 5 to 7 (direct reports).
  await sql(
    `insert into app.assignments (workspace_id, cycle_id, rater_id, ratee_id, rater_group_type)
     select $1, $2, rater.id::uuid, ratee.id::uuid,
            case when k.k = 0 then 'SELF' when k.k = 1 then 'MANAGER' when k.k <= 4 then 'PEER' else 'DIRECT_REPORT' end
     from unnest($3::text[]) with ordinality ratee(id, n)
     cross join generate_series(0, 7) k(k)
     join unnest($3::text[]) with ordinality rater(id, n) on rater.n = ratee.n + k.k
     where ratee.n <= $4`,
    [ws.id, cycleId, people, ratees],
  );
  await sql(`update app.cycles set status = 'ACTIVE', purpose = 'DEVELOPMENT', activated_at = now(), activated_by = $2 where id = $1`, [cycleId, ws.owner.personId]);
  await sql(
    `update app.assignments set answerer_sub = 'synthetic', opened_at = now(), notice_seen_at = now(), status = 'SUBMITTED', submitted_at = now()
     where cycle_id = $1`, [cycleId],
  );
  await sql(
    `insert into app.responses (assignment_id, question_id, workspace_id, numeric_value, text_value, selected_option_ids)
     select a.id, q.id, $1,
            case when q.kind = 'RATING' then 1 + (hashtext(a.id::text || q.id) & 2147483647) % 5 end,
            case when q.kind = 'TEXT' then 'A comment of ordinary length about how this person works with others, ' || left(a.id::text, 8) || '.' end,
            case when q.kind = 'MCQ' then jsonb_build_array(q.options ->> ((hashtext(q.id || a.id::text) & 2147483647) % 4))::text end
     from app.assignments a
     cross join jsonb_to_recordset($3::jsonb) q(id text, kind text, options jsonb)
     where a.cycle_id = $2`,
    [ws.id, cycleId, JSON.stringify(list.map((q: any) => ({
      id: q.id, kind: q.type, options: q.options?.map((o: any) => o.id) ?? null,
    })))],
  );
  await sql('update app.workspace_usage set used_bytes = app.counted_bytes(workspace_id) where workspace_id = $1', [ws.id]);
  await sql('analyze app.responses, app.assignments');
  return { cycleId, ratees: reviewees, assignments: ratees * 8, answers: ratees * 8 * questions, questions };
}
