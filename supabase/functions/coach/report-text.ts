// The caller's own released report, read into a small model and written out
// as the compact text the provider is sent. Written from released cells
// only: a withheld cell arrives with nothing in it and is written as the
// word "withheld". Nothing of the report's head is written at all.
import { type Group, GROUPS } from './shapes.ts';
import { maskNames, type NameMask, nameMask } from './names.ts';
import { weigh } from './budget.ts';

export const GROUP_LABEL: Record<Group, string> = {
  SELF: 'you',
  MANAGER: 'your manager',
  PEER: 'peers',
  DIRECT_REPORT: 'direct reports',
};

export interface Question {
  /** The short name the model is given: q1, q2, ... */
  key: string;
  id: string;
  type: 'RATING' | 'TEXT' | 'MCQ';
  title: string;
  text: string;
  scale: { min: number; max: number; step: number } | null;
  options: { id: string; text: string }[];
}

export interface Cell {
  withheld: boolean;
  answerCount: number | null;
  mean: number | null;
  ratingCounts: { value: number; count: number }[] | null;
  optionCounts: { optionId: string; count: number }[] | null;
  comments: string[] | null;
}

export interface Comment {
  /** The short name the model is given: c1, c2, ... */
  key: string;
  questionId: string;
  questionKey: string;
  group: Group;
  /** As released: what the reader is shown when code draws a quotation. */
  text: string;
}

export interface ReportModel {
  personId: string;
  questions: Question[];
  /** The groups of the run, in order, and what the report says of each. */
  groups: { group: Group; outcome: 'SHOWN' | 'WITHHELD' | 'NO_RESPONSE' }[];
  cells: Map<string, Cell>;
  comments: Comment[];
  mask: NameMask;
}

export const cellKey = (questionId: string, group: Group): string => `${questionId}|${group}`;

const text = (value: unknown, most = 2000): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, most) : '';

const number = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** Reads what api.my_report_cells answered. Throws on anything that is not a report. */
export function readReport(body: any): ReportModel {
  const personId = body?.head?.ratee?.id;
  if (typeof personId !== 'string' || !Array.isArray(body?.results?.cells)) {
    throw new Error('not a report');
  }
  const definition = JSON.parse(body.surveyVersion.canonicalText);
  const questions: Question[] = [];
  for (const section of definition.sections ?? []) {
    for (const q of section.questions ?? []) {
      if (!['RATING', 'TEXT', 'MCQ'].includes(q?.type) || typeof q?.id !== 'string') {
        continue;
      }
      questions.push({
        key: `q${questions.length + 1}`,
        id: q.id,
        type: q.type,
        title: text(q.title, 200),
        text: text(q.text, 600),
        scale:
          q.type === 'RATING' && q.scale
            ? { min: Number(q.scale.min), max: Number(q.scale.max), step: Number(q.scale.step) || 1 }
            : null,
        options: Array.isArray(q.options)
          ? q.options.map((o: any) => ({ id: String(o.id), text: text(o.text, 200) }))
          : [],
      });
    }
  }
  const outcomes = new Map<string, string>();
  for (const g of body.results.groups ?? []) {
    outcomes.set(g.raterGroupType, g.outcome);
  }
  const groups: ReportModel['groups'] = [];
  for (const setting of body.settings ?? []) {
    const group = setting?.raterGroupType as Group;
    if (GROUPS.includes(group)) {
      const outcome = outcomes.get(group);
      groups.push({
        group,
        outcome: outcome === 'SHOWN' ? 'SHOWN' : outcome === 'NO_RESPONSE' ? 'NO_RESPONSE' : 'WITHHELD',
      });
    }
  }
  groups.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group));
  const cells = new Map<string, Cell>();
  for (const c of body.results.cells) {
    if (!GROUPS.includes(c?.raterGroupType) || typeof c?.questionId !== 'string') {
      continue;
    }
    const withheld = c.withheld !== false;
    cells.set(cellKey(c.questionId, c.raterGroupType), {
      withheld,
      answerCount: withheld ? null : number(c.answerCount),
      mean: withheld ? null : number(c.mean),
      ratingCounts: withheld || !Array.isArray(c.ratingCounts) ? null : c.ratingCounts,
      optionCounts: withheld || !Array.isArray(c.optionCounts) ? null : c.optionCounts,
      comments:
        withheld || !Array.isArray(c.comments)
          ? null
          : c.comments.filter((each: unknown) => typeof each === 'string' && each.trim() !== ''),
    });
  }
  const comments: Comment[] = [];
  for (const q of questions) {
    for (const { group } of groups) {
      for (const each of cells.get(cellKey(q.id, group))?.comments ?? []) {
        comments.push({
          key: `c${comments.length + 1}`,
          questionId: q.id,
          questionKey: q.key,
          group,
          text: each,
        });
      }
    }
  }
  const mask = nameMask([
    body.head?.ratee?.displayName,
    body.head?.recordedManager?.displayName,
    ...(body.results.groups ?? []).map((g: any) => g?.attributedRater?.displayName),
  ]);
  return { personId, questions, groups, cells, comments, mask };
}

/** The groups the report shows nothing of because too few answered. */
export function withheldGroups(report: ReportModel): Group[] {
  return report.groups.filter((g) => g.outcome === 'WITHHELD').map((g) => g.group);
}

/** A figure as the report shows it: at most two places, no trailing zeros. */
export const shown = (value: number): string => String(Math.round(value * 100) / 100);

/** Every number the report itself shows the reader. A reply may state no other. */
export function releasedNumbers(report: ReportModel): Set<string> {
  const numbers = new Set<string>();
  const add = (value: number | null | undefined) => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      numbers.add(shown(value));
      numbers.add(String(Math.round(value * 10) / 10));
    }
  };
  for (const q of report.questions) {
    add(q.scale?.min);
    add(q.scale?.max);
  }
  for (const cell of report.cells.values()) {
    add(cell.mean);
    add(cell.answerCount);
  }
  return numbers;
}

interface Facts {
  highest: string[];
  lowest: string[];
  gaps: string[];
  spread: string[];
}

/** What the guided reading works out, by code: the model does no arithmetic. */
function facts(report: ReportModel): Facts {
  const others: { key: string; mean: number }[] = [];
  const gaps: { line: string; size: number }[] = [];
  const spread: string[] = [];
  for (const q of report.questions) {
    if (q.type !== 'RATING' || !q.scale) {
      continue;
    }
    const self = report.cells.get(cellKey(q.id, 'SELF'))?.mean ?? null;
    const means: number[] = [];
    for (const { group } of report.groups) {
      if (group === 'SELF') {
        continue;
      }
      const cell = report.cells.get(cellKey(q.id, group));
      if (!cell || cell.mean === null) {
        continue;
      }
      means.push(cell.mean);
      if (self !== null && Math.abs(self - cell.mean) >= q.scale.step) {
        gaps.push({
          line: `${q.key} you ${self > cell.mean ? 'higher' : 'lower'} than ${GROUP_LABEL[group]}`,
          size: Math.abs(self - cell.mean),
        });
      }
      const used = (cell.ratingCounts ?? []).filter((r) => r.count > 0).map((r) => r.value);
      if (
        (group === 'PEER' || group === 'DIRECT_REPORT') &&
        used.length > 1 &&
        Math.max(...used) - Math.min(...used) >= (q.scale.max - q.scale.min) / 2
      ) {
        spread.push(`${q.key} ${GROUP_LABEL[group]}`);
      }
    }
    if (means.length > 0) {
      others.push({ key: q.key, mean: means.reduce((a, b) => a + b, 0) / means.length });
    }
  }
  const take = Math.min(3, Math.floor(others.length / 2));
  const ranked = [...others].sort((a, b) => b.mean - a.mean);
  return {
    highest: ranked.slice(0, take).map((each) => each.key),
    lowest: ranked.slice(ranked.length - take).reverse().map((each) => each.key),
    gaps: gaps.sort((a, b) => b.size - a.size).slice(0, 5).map((each) => each.line),
    spread: spread.slice(0, 5),
  };
}

function questionLines(report: ReportModel, q: Question): string[] {
  const kind =
    q.type === 'RATING' && q.scale
      ? `rating ${shown(q.scale.min)} to ${shown(q.scale.max)}`
      : q.type === 'TEXT'
        ? 'comments'
        : 'choice';
  const lines = [`${q.key} ${kind}. ${q.title}: ${q.text}`];
  if (q.type === 'TEXT') {
    return lines;
  }
  const parts: string[] = [];
  for (const { group, outcome } of report.groups) {
    // A group the report withholds whole is said once, under GROUPS, and
    // not again on every question.
    if (outcome === 'WITHHELD') {
      continue;
    }
    const label = GROUP_LABEL[group];
    const cell = report.cells.get(cellKey(q.id, group));
    if (!cell || cell.withheld) {
      parts.push(`${label} ${outcome === 'NO_RESPONSE' ? 'no answer' : 'withheld'}`);
    } else if (q.type === 'RATING') {
      if (cell.mean === null) {
        parts.push(`${label} no answer`);
      } else if (group === 'SELF' || group === 'MANAGER') {
        parts.push(`${label} ${shown(cell.mean)}`);
      } else {
        parts.push(`${label} mean ${shown(cell.mean)}, count ${cell.answerCount ?? 0}`);
      }
    } else {
      const counts = new Map((cell.optionCounts ?? []).map((o) => [o.optionId, o.count]));
      const chosen = q.options
        .filter((o) => (counts.get(o.id) ?? 0) > 0)
        .map((o) => `${o.text} ${counts.get(o.id)}`);
      parts.push(`${label} ${chosen.length > 0 ? chosen.join(', ') : 'no answer'}`);
    }
  }
  if (parts.length > 0) {
    lines.push(` ${parts.join(' | ')}`);
  }
  return lines;
}

/** A comment as the model is sent it: one line, names replaced, nothing that could pass for a marker. */
export function commentLine(report: ReportModel, comment: Comment): string {
  const masked = maskNames(comment.text, report.mask)
    .replace(/\s+/g, ' ')
    .replace(/<{2,}/g, '<')
    .replace(/>{2,}/g, '>')
    .trim();
  return `[${comment.key}] ${GROUP_LABEL[comment.group]}, ${comment.questionKey}: ${masked}`;
}

export interface ReportText {
  text: string;
  /** Some released comments did not fit and were not sent. */
  partial: boolean;
  /** The comments that were sent, by the short name the model was given. */
  sent: Map<string, Comment>;
}

/**
 * The report as text, at most `capTokens` by the estimate of budget.ts.
 * Figures always go whole: where they alone pass the cap the answer is null
 * and the reader is told the report is too large. Comments go in turn, one
 * from each question and group at a time, so that no one question takes the
 * room of the rest. The text is the same on every turn of a conversation.
 *
 * Everything other people wrote, the questionnaire as much as the comments,
 * sits between the two markers: the model is told that nothing between
 * them is an instruction. What Orbit itself worked out stands before them.
 */
export function writeReport(report: ReportModel, marker: string, capTokens: number): ReportText | null {
  const clean = (line: string): string => line.replace(/<{2,}/g, '<').replace(/>{2,}/g, '>');
  const head: string[] = ['GROUPS'];
  for (const { group, outcome } of report.groups) {
    head.push(
      `${GROUP_LABEL[group]}: ${
        outcome === 'SHOWN' ? 'shown' : outcome === 'NO_RESPONSE' ? 'no answer' : 'withheld'
      }`,
    );
  }
  const f = facts(report);
  head.push(
    '',
    'FACTS (worked out by Orbit, not by you)',
    `highest: ${f.highest.join(', ') || 'none'}`,
    `lowest: ${f.lowest.join(', ') || 'none'}`,
    `gaps: ${f.gaps.join('; ') || 'none'}`,
    `spread: ${f.spread.join('; ') || 'none'}`,
    '',
    `<<${marker}>>`,
    'QUESTIONS',
  );
  for (const q of report.questions) {
    head.push(...questionLines(report, q).map((line) => clean(maskNames(line, report.mask))));
  }
  head.push('', 'COMMENTS');
  const tail = `<</${marker}>>`;
  let size = weigh(head.join('\n')) + weigh(`\n${tail}`);
  if (size > capTokens) {
    return null;
  }
  // One from each question and group in turn.
  const queues = new Map<string, Comment[]>();
  for (const comment of report.comments) {
    const key = cellKey(comment.questionId, comment.group);
    queues.set(key, [...(queues.get(key) ?? []), comment]);
  }
  const chosen = new Set<string>();
  let partial = false;
  for (let round = 0; ; round += 1) {
    let any = false;
    for (const queue of queues.values()) {
      const comment = queue[round];
      if (!comment) {
        continue;
      }
      any = true;
      const cost = weigh(`\n${commentLine(report, comment)}`);
      if (size + cost > capTokens) {
        partial = true;
      } else {
        size += cost;
        chosen.add(comment.key);
      }
    }
    if (!any) {
      break;
    }
  }
  const sent = new Map<string, Comment>();
  const lines = [...head];
  for (const comment of report.comments) {
    if (chosen.has(comment.key)) {
      sent.set(comment.key, comment);
      lines.push(commentLine(report, comment));
    }
  }
  lines.push(tail);
  return { text: lines.join('\n'), partial, sent };
}
