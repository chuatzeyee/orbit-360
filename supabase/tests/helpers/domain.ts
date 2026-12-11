// The scene of the domain tests: a questionnaire published, a run set up, and
// the people who answer it. Built through the real functions.
import { createHash } from 'node:crypto';
import { ok } from './expect.ts';
import type { Persona } from './personas.ts';
import { sql, type Row } from './db.ts';
import { member, workspace, type Workspace } from './world.ts';

/** A draft as the editor would send it: no identifiers, one question of each kind. */
export function draftBody(extra: Row = {}): Row {
  return {
    title: `Team review ${Math.random().toString(36).slice(2, 8)}`,
    description: 'How we work together.',
    displayMode: 'SEQUENTIAL',
    sections: [
      {
        name: 'Working together',
        description: null,
        questions: [
          {
            type: 'RATING', title: 'Listens', text: 'Listens before deciding.', selfText: 'I listen before deciding.',
            category: 'Collaboration', isRequired: true,
            scale: { min: 1, max: 5, step: 1, minLabel: 'Rarely', maxLabel: 'Always' },
            ratingDisplay: 'STARS',
          },
          {
            type: 'TEXT', title: 'One thing', text: 'One thing to keep doing.', selfText: null,
            category: 'Collaboration', isRequired: false,
          },
          {
            type: 'MCQ', title: 'Pace', text: 'The pace of work is', selfText: null,
            category: 'Delivery', isRequired: false, allowsMultiple: false,
            options: [{ text: 'Too slow' }, { text: 'About right' }, { text: 'Too fast' }],
          },
          {
            type: 'MCQ', title: 'Strengths', text: 'Strengths shown', selfText: null,
            category: 'Delivery', isRequired: false, allowsMultiple: true,
            options: [{ text: 'Clarity' }, { text: 'Care' }, { text: 'Speed' }],
          },
        ],
      },
    ],
    ...extra,
  };
}

/** The engine's canonical form, as libs/engine writes it: the keys in the contract's order, no white space. */
export function canonical(definition: any): string {
  const question = (q: any) => {
    const common = {
      id: q.id, type: q.type, title: q.title, text: q.text, selfText: q.selfText,
      category: q.category, isRequired: q.isRequired,
    };
    if (q.type === 'RATING') {
      const { min, max, step, minLabel, maxLabel } = q.scale;
      return { ...common, scale: { min, max, step, minLabel, maxLabel }, ratingDisplay: q.ratingDisplay };
    }
    if (q.type === 'MCQ') {
      return { ...common, allowsMultiple: q.allowsMultiple, options: q.options.map(({ id, text }: any) => ({ id, text })) };
    }
    return common;
  };
  return JSON.stringify({
    title: definition.title,
    description: definition.description,
    displayMode: definition.displayMode,
    sections: definition.sections.map((s: any) => ({
      id: s.id, name: s.name, description: s.description, questions: s.questions.map(question),
    })),
  });
}

export const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

export interface Published {
  surveyId: string;
  versionId: string;
  definition: any;
  canonicalText: string;
  checksum: string;
  /** The questions by their title, for answering. */
  q: Record<string, any>;
}

/** Creates a questionnaire, saves a draft and publishes it. */
export async function publish(ws: Workspace, body: Row = draftBody(), who: Persona = ws.owner): Promise<Published> {
  const made = await ok(who, 'create_survey', { ws: ws.id, body: JSON.stringify({ title: body.title }) });
  const saved = await ok(who, 'save_survey_draft', {
    ws: ws.id, survey_id: made.id, body: JSON.stringify(body), edit_counter: made.editCounter,
  });
  const canonicalText = canonical(saved.definition);
  const out = await ok(who, 'publish_survey', {
    ws: ws.id, survey_id: made.id, canonical_text: canonicalText, edit_counter: saved.editCounter,
  });
  const q: Record<string, any> = {};
  for (const section of saved.definition.sections) {
    for (const question of section.questions) {
      q[question.title] = question;
    }
  }
  return {
    surveyId: made.id, versionId: out.version.id, definition: saved.definition,
    canonicalText, checksum: out.version.checksum, q,
  };
}

const day = (offset: number): string =>
  new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

/** The body of create_cycle for a run that starts today. */
export function cycleBody(versionId: string, extra: Row = {}): Row {
  return {
    name: `Run ${Math.random().toString(36).slice(2, 8)}`,
    surveyVersionId: versionId,
    startDate: day(0),
    endDate: day(30),
    raterGroups: ['SELF', 'MANAGER', 'PEER'],
    purpose: 'DEVELOPMENT',
    ...extra,
  };
}

export interface Scene {
  ws: Workspace;
  owner: Persona;
  boss: Persona;
  ratee: Persona;
  peers: Persona[];
  survey: Published;
  cycleId: string;
  /** Assignment identifiers by the label of the reviewer: self, boss, peer0, peer1, ... */
  assignment: Record<string, string>;
}

export interface SceneOptions {
  label?: string;
  peers?: number;
  /** DRAFT leaves the run a draft; CLOSED answers nothing and closes. */
  until?: 'DRAFT' | 'ACTIVE' | 'CLOSED';
  body?: Row;
  cycle?: Row;
  /** False leaves the notice of the run unseen by everyone, for the tests about it. */
  noticeSeen?: boolean;
}

/**
 * A workspace with a manager, one reviewee who reports to them and some
 * peers, all accepted; a questionnaire published; a run with the reviewee
 * reviewed by themselves, their manager and each peer.
 */
export async function scene(options: SceneOptions = {}): Promise<Scene> {
  const ws = await workspace(options.label ?? 'run');
  const boss = await member(ws, 'MANAGER');
  const ratee = await member(ws, 'STAFF', { managerId: boss.personId });
  const peers: Persona[] = [];
  for (let at = 0; at < (options.peers ?? 3); at += 1) {
    peers.push(await member(ws, 'STAFF'));
  }
  const survey = await publish(ws, options.body ?? draftBody());
  const cycle = await ok(ws.owner, 'create_cycle', {
    ws: ws.id, body: JSON.stringify(cycleBody(survey.versionId, options.cycle)),
  });
  await ok(ws.owner, 'set_cycle_ratees', {
    ws: ws.id, cycle_id: cycle.id, people: JSON.stringify([ratee.personId]),
  });
  const rows = [
    { raterId: ratee.personId, rateeId: ratee.personId, raterGroupType: 'SELF' },
    { raterId: boss.personId, rateeId: ratee.personId, raterGroupType: 'MANAGER' },
    ...peers.map((peer) => ({ raterId: peer.personId, rateeId: ratee.personId, raterGroupType: 'PEER' })),
  ];
  const added = await ok(ws.owner, 'add_assignments', {
    ws: ws.id, cycle_id: cycle.id, assignment_rows: JSON.stringify(rows),
  });
  const assignment: Record<string, string> = { self: added.assignmentIds[0], boss: added.assignmentIds[1] };
  peers.forEach((_, at) => {
    assignment[`peer${at}`] = added.assignmentIds[2 + at];
  });
  const made: Scene = { ws, owner: ws.owner, boss, ratee, peers, survey, cycleId: cycle.id, assignment };
  if ((options.until ?? 'ACTIVE') !== 'DRAFT') {
    await activate(made, options.noticeSeen ?? true);
  }
  if (options.until === 'CLOSED') {
    await ok(ws.owner, 'close_cycle', { ws: ws.id, cycle_id: cycle.id });
  }
  return made;
}

/**
 * Starts the run, confirming every small group readiness reports. Unless told
 * otherwise the notice of the run then counts as seen by everyone in it, as
 * if each had read it and gone on: the tests about the notice itself pass
 * `false` and go through cycle_notice and acknowledge_notice.
 */
export async function activate(s: Scene, noticeSeen = true): Promise<any> {
  const readiness = await ok(s.owner, 'cycle_readiness', { ws: s.ws.id, cycle_id: s.cycleId });
  const confirmed = readiness.smallGroups.map((group: any) => ({
    rateeId: group.ratee.id, raterGroupType: group.raterGroupType,
  }));
  const started = await ok(s.owner, 'activate_cycle', {
    ws: s.ws.id, cycle_id: s.cycleId, confirmed: JSON.stringify(confirmed),
  });
  if (noticeSeen) {
    await seen(s.cycleId);
  }
  return started;
}

/** Marks the notice of a run as seen by every reviewer and reviewee of it. */
export async function seen(cycleId: string): Promise<void> {
  await sql('update app.assignments set notice_seen_at = now() where cycle_id = $1 and notice_seen_at is null', [cycleId]);
  await sql('update app.cycle_ratees set notice_seen_at = now() where cycle_id = $1 and notice_seen_at is null', [cycleId]);
}

/** One change to one answer, as save_answers takes it. */
export function answer(question: any, value: number | string | string[] | null): Row {
  return {
    questionId: question.id,
    numericValue: typeof value === 'number' ? value : null,
    textValue: typeof value === 'string' ? value : null,
    selectedOptionIds: Array.isArray(value) ? value : null,
  };
}

/** Opens, saves and (unless told not to) submits a review with a rating and a comment. */
export async function review(
  s: Scene, who: Persona, assignmentId: string, comment = 'Keep going.', submit = true,
): Promise<void> {
  const opened = await ok(who, 'my_assignment', { ws: s.ws.id, assignment_id: assignmentId });
  await ok(who, 'save_answers', {
    ws: s.ws.id, assignment_id: assignmentId, save_counter: opened.saveCounter,
    answers: JSON.stringify([answer(s.survey.q.Listens, 4), answer(s.survey.q['One thing'], comment)]),
  });
  if (submit) {
    await ok(who, 'submit_assignment', { ws: s.ws.id, assignment_id: assignmentId });
  }
}
