import type {
  AssignmentSummary,
  LandingEntry,
  QuestionProgress,
  ReviewSessionMemberSummary,
  ReviewSessionSummary,
} from '@orbit360/contract';
import {
  type DialGroup,
  type TickTone,
  type Who,
  formatDate,
  formatDateTime,
  formatTime,
} from '../../../shared/ui';
import { formAddress } from '../addresses';
import { reviewSessionAddress } from '../review-session/review-session.api';
import { namesInWords } from '../review-session/review-session.state';
import {
  REVIEW_SESSION,
  sessionAction,
  shownAs,
} from '../review-session/words';
import { ASSIGNMENT_STATUS_WORD, outOf } from '../stand-ins/words';
import {
  FORM,
  READ_WHAT_YOU_SENT,
  entryAction,
  groupOf,
  relationshipChip,
} from '../words';

// The rows of My feedback, as pure functions of the entries the server sends. A review session spans its reviewees as rows: the cells it shares (the
// relationship, when it was last saved, the one action) sit on its first row only.

/** The tone of a row's state word, after the design's ".state" classes. */
export type StateTone = 'mute' | 'off' | 'done';

/** One action of a row: the first word shown, the rest read out, where it goes. */
export interface RowAction {
  readonly visible: string;
  readonly hidden: string;
  readonly address: string[];
  readonly started: boolean;
}

/** The cells a review session shares across its rows, and a single form's own. */
export interface RowLead {
  readonly span: number;
  readonly relationship: string;
  readonly shown: string;
  readonly saved: string;
  readonly action: RowAction;
  /** The cycle the form belongs to, named only where the list holds more than one. */
  readonly cycle?: string;
}

export interface ToDoRow {
  readonly key: string;
  readonly name: string;
  /** The reviewee's colour in a review session; null for a form of its own. */
  readonly who: Who | null;
  readonly n: number;
  readonly on: number;
  readonly tone: TickTone;
  readonly state: string;
  readonly stateTone: StateTone;
  readonly overdue: boolean;
  readonly lead: RowLead | null;
}

export interface SentRow {
  readonly key: string;
  readonly names: readonly {
    readonly name: string;
    readonly who: Who | null;
  }[];
  readonly title: string;
  readonly note: string;
  readonly action: RowAction;
}

/** "Continue feedback for Ben Thorne": the first word shown, the rest for a screen reader. */
function splitAction(
  words: string,
  forWhom: string,
): Omit<RowAction, 'address' | 'started'> {
  const [visible, ...rest] = words.split(' ');
  const hidden = [rest.join(' '), forWhom].filter(Boolean).join(' for ');
  return { visible, hidden: hidden ? ` ${hidden}` : '' };
}

function stateOf(
  { answeredCount, questionCount }: QuestionProgress,
  submitted: boolean,
): Pick<ToDoRow, 'n' | 'on' | 'state' | 'stateTone'> {
  if (submitted) {
    return {
      n: questionCount,
      on: questionCount,
      state: REVIEW_SESSION.submitted,
      stateTone: 'done',
    };
  }
  if (questionCount === 0) {
    return { n: 0, on: 0, state: FORM.noAnswerRequired, stateTone: 'mute' };
  }
  return answeredCount === 0
    ? {
        n: questionCount,
        on: 0,
        state: ASSIGNMENT_STATUS_WORD.PENDING.word,
        stateTone: 'off',
      }
    : {
        n: questionCount,
        on: answeredCount,
        state: outOf(answeredCount, questionCount),
        stateTone: 'mute',
      };
}

function assignmentRow(entry: AssignmentSummary): ToDoRow {
  const self = entry.raterGroupType === 'SELF';
  const started = entry.status === 'IN_PROGRESS';
  return {
    key: entry.id,
    name: entry.ratee.displayName,
    who: null,
    tone: groupOf(entry.raterGroupType),
    overdue: entry.isOverdue,
    ...stateOf(entry.progress, false),
    lead: {
      span: 1,
      relationship: relationshipChip(entry.raterGroupType),
      shown: shownAs(entry.raterGroupType, entry.anonymity),
      saved: '',
      action: {
        ...splitAction(
          entryAction(started, self),
          self ? '' : entry.ratee.displayName,
        ),
        address: formAddress(entry.id),
        started,
      },
    },
  };
}

/** The relationships of a session's members, each once, in the order they first appear. */
function relationshipsOf(
  members: readonly ReviewSessionMemberSummary[],
): string {
  const seen = [...new Set(members.map((member) => member.raterGroupType))];
  return seen.map(relationshipChip).join(', ');
}

/** How a session's answers are shown, where every member's are shown the same way. */
function shownOf(members: readonly ReviewSessionMemberSummary[]): string {
  const ways = new Set(
    members.map((member) => shownAs(member.raterGroupType, member.anonymity)),
  );
  return ways.size === 1 ? [...ways][0] : '';
}

function sessionLead(session: ReviewSessionSummary): RowLead {
  const names = namesInWords(
    session.members.map((member) => member.ratee.displayName),
  );
  return {
    span: session.members.length,
    relationship: `${relationshipsOf(session.members)}, one review session`,
    shown: shownOf(session.members),
    saved: session.lastSavedAt ? formatDateTime(session.lastSavedAt) : '',
    action: {
      ...splitAction(sessionAction(session.state), names),
      address: reviewSessionAddress(session.id),
      started: session.state !== 'NOT_STARTED',
    },
  };
}

function sessionRows(session: ReviewSessionSummary): readonly ToDoRow[] {
  return session.members.map((member, index) => ({
    key: member.assignmentId,
    name: member.ratee.displayName,
    who: member.position as Who,
    tone: groupOf(member.raterGroupType),
    overdue: session.isOverdue,
    ...stateOf(member.progress, member.status === 'SUBMITTED'),
    lead: index === 0 ? sessionLead(session) : null,
  }));
}

/**
 * The rows of the To do table, in the entries' order. Where the list holds forms of
 * more than one cycle, each form says which cycle it belongs to.
 */
export function toDoRows(
  entries: readonly LandingEntry[],
  nameCycle = false,
): readonly ToDoRow[] {
  return entries.flatMap((entry) => {
    const [rows, cycle] =
      entry.kind === 'ASSIGNMENT'
        ? [[assignmentRow(entry.assignment)], entry.assignment.cycle.name]
        : [sessionRows(entry.reviewSession), entry.reviewSession.cycle.name];
    return nameCycle
      ? rows.map((row) =>
          row.lead ? { ...row, lead: { ...row.lead, cycle } } : row,
        )
      : rows;
  });
}

/** "Your peer, sent 2 Dec 2026 at 14:30". */
function sentNote(relationship: string, at: string | null): string {
  return at
    ? `${relationship}, sent ${formatDate(at)} at ${formatTime(at)}`
    : relationship;
}

/** The rows of the Submitted list, in the entries' order. */
export function sentRows(entries: readonly LandingEntry[]): readonly SentRow[] {
  return entries.map((entry) => {
    if (entry.kind === 'ASSIGNMENT') {
      const { assignment } = entry;
      const self = assignment.raterGroupType === 'SELF';
      return {
        key: assignment.id,
        names: [{ name: assignment.ratee.displayName, who: null }],
        title: assignment.ratee.displayName,
        note: sentNote(
          relationshipChip(assignment.raterGroupType),
          assignment.submittedAt,
        ),
        action: {
          visible: READ_WHAT_YOU_SENT,
          hidden: self ? '' : ` for ${assignment.ratee.displayName}`,
          address: formAddress(assignment.id),
          started: true,
        },
      };
    }
    const { reviewSession: session } = entry;
    const names = session.members.map((member) => member.ratee.displayName);
    return {
      key: session.id,
      names: session.members.map((member) => ({
        name: member.ratee.displayName,
        who: member.position as Who,
      })),
      title: namesInWords(names),
      note: sentNote(relationshipsOf(session.members), session.lastSubmittedAt),
      action: {
        visible: READ_WHAT_YOU_SENT,
        hidden: ` for ${namesInWords(names)}`,
        address: reviewSessionAddress(session.id),
        started: true,
      },
    };
  });
}

/**
 * The groups of the dial: one per form, a tick per question, the answered ones in. The
 * dial caps and scales the ticks it draws itself; the figure at the centre keeps the
 * true counts.
 */
export function dialGroupsOf(
  entries: readonly LandingEntry[],
): readonly DialGroup[] {
  return entries.flatMap(groupsOf);
}

function groupsOf(entry: LandingEntry): readonly DialGroup[] {
  if (entry.kind === 'ASSIGNMENT') {
    const { progress, status, raterGroupType } = entry.assignment;
    return [
      dialGroup(progress, status === 'SUBMITTED', groupOf(raterGroupType)),
    ];
  }
  return entry.reviewSession.members.map((member) =>
    dialGroup(
      member.progress,
      member.status === 'SUBMITTED',
      groupOf(member.raterGroupType),
    ),
  );
}

function dialGroup(
  progress: QuestionProgress,
  submitted: boolean,
  tone: TickTone,
): DialGroup {
  const { n, on } = stateOf(progress, submitted);
  return { n, done: on, tone };
}
