import {
  MAX_ANSWERS_PER_SAVE,
  type AssignmentId,
  type AssignmentStatus,
  type DateOnly,
  type IsoDateTime,
  type MissingAnswers,
  type InvalidStoredAnswer,
  type SurveyImageForRater,
} from '@orbit360/contract';
import {
  responseAssignmentMapper,
  responseCheckSubmittable,
  responseProgress,
  responseStoredAnswer,
  responseVersionIndex,
} from '@orbit360/engine';
import { notFound, refuse, type Refusal } from '../../answers';
import type {
  AssignmentRow,
  DemoState,
  ReadState,
  ResponseRow,
  SurveyVersionRow,
  UserRow,
} from '../state';
import {
  aCount,
  aListOf,
  aNumber,
  anId,
  anObjectOf,
  nullOr,
  someText,
  type Check,
} from './request-body';

/**
 * What a rater's operations share, on one assignment and on a review session
 * alike: how an assignment is found, how a save and a submission are written,
 * and the words of each refusal. An assignment is found as its rater and by
 * nobody else, whatever role they hold.
 */

export const cycleClosed = (): Refusal =>
  refuse(
    'ASSIGNMENT_CYCLE_CLOSED',
    'This cycle has closed. Feedback that was not submitted will not be counted.',
  );

export const alreadySubmitted = (): Refusal =>
  refuse(
    'ASSIGNMENT_ALREADY_SUBMITTED',
    'This feedback has already been submitted and can no longer be changed.',
  );

export const outOfDate = (assignmentIds: readonly AssignmentId[]): Refusal =>
  refuse(
    'ASSIGNMENT_OUT_OF_DATE',
    'Answers have been saved elsewhere since this form last read them.',
    { assignmentIds },
  );

/** The shape of one answer of a save. Whether it fits the questionnaire is for the answer rules, which refuse that one answer and not the save. */
export const AN_ANSWER_CHANGE: Check = anObjectOf({
  questionId: anId,
  numericValue: nullOr(aNumber),
  textValue: nullOr(someText),
  selectedOptionIds: nullOr(aListOf(anId)),
});

/** The answers of one save: at least one, each question once. */
export const THE_ANSWERS: Check = aListOf(AN_ANSWER_CHANGE, {
  min: 1,
  max: MAX_ANSWERS_PER_SAVE,
  distinctBy: (answer) =>
    (answer as { questionId?: unknown } | null)?.questionId,
});

export const A_SAVE_COUNTER: Check = aCount;

/** The status of an assignment's cycle; a cycle not kept reads as a draft, which hides the assignment. */
function cycleStatusOf(state: ReadState, assignment: AssignmentRow): string {
  return (
    state.cycles.find(({ id }) => id === assignment.cycleId)?.status ?? 'DRAFT'
  );
}

/**
 * The assignment, found as its rater. One that does not exist, is somebody
 * else's or belongs to a draft cycle is the same `NOT_FOUND`.
 */
export function ownedAssignment(
  state: ReadState,
  me: UserRow,
  assignmentId: string,
): AssignmentRow {
  const assignment = state.assignments.find(
    (each) => each.id === assignmentId && each.raterId === me.id,
  );
  if (!assignment || cycleStatusOf(state, assignment) === 'DRAFT') {
    throw notFound();
  }
  return assignment;
}

/** Refuses a save, a submission or the opening of unsubmitted work unless the cycle is active. Its state decides; its dates never do. */
export function requireActiveCycle(
  state: ReadState,
  assignment: Pick<AssignmentRow, 'cycleId'>,
): void {
  const cycle = state.cycles.find(({ id }) => id === assignment.cycleId);
  if (cycle?.status !== 'ACTIVE') {
    throw cycleClosed();
  }
}

/** The questionnaire version a cycle is bound to, exactly as it was published. */
export function versionOfCycle(
  state: ReadState,
  cycleId: string,
): SurveyVersionRow {
  const cycle = state.cycles.find(({ id }) => id === cycleId);
  const version = state.surveyVersions.find(
    ({ id }) => id === cycle?.surveyVersionId,
  );
  if (!version) {
    throw refuse(
      'SURVEY_VERSION_UNREADABLE',
      'The questionnaire of this cycle cannot be read.',
    );
  }
  return version;
}

/** The stored answers of one assignment. */
export function answersOf(
  state: ReadState,
  assignmentId: string,
): readonly ResponseRow[] {
  return state.responses.filter(
    (response) => response.assignmentId === assignmentId,
  );
}

/** The answers of an assignment as the mappers of a review session read them: with the time of saving as a date. */
export function savedAnswersOf(state: ReadState, assignmentId: string) {
  return answersOf(state, assignmentId).map((row) => ({
    ...row,
    savedAt: new Date(row.savedAt),
  }));
}

/** What a summary says that no row of the assignment holds: the title, the progress and the day. */
export function summaryFactsOf(
  state: ReadState,
  assignment: AssignmentRow,
  today: DateOnly,
): responseAssignmentMapper.SummaryFacts {
  const { definition } = versionOfCycle(state, assignment.cycleId);
  return {
    surveyTitle: definition.title,
    progress: responseProgress.progressOf(
      responseVersionIndex.indexOf(definition),
      answersOf(state, assignment.id).map(responseStoredAnswer.storedAnswerOf),
    ),
    today,
  };
}

/**
 * The pictures of a questionnaire as its rater is shown them. The
 * demonstration's questionnaires are sent without pictures here; the pictures
 * an administrator attaches are shown in the editor.
 */
export function picturesForRater(): readonly SurveyImageForRater[] {
  return [];
}

/** What the answer rules accepted of one assignment's part of a save. */
export interface AcceptedChanges {
  readonly toStore: ReadonlyArray<{
    readonly questionId: string;
    readonly value: responseStoredAnswer.AnswerValue;
  }>;
  readonly toRemove: readonly string[];
}

/**
 * Writes an accepted save: the answers stored and removed, the counter up by
 * one, and the status `IN_PROGRESS` once a value is stored. Call it only with
 * something to store or to remove.
 */
export function writeSave(
  draft: DemoState,
  assignment: AssignmentRow,
  { toStore, toRemove }: AcceptedChanges,
  now: Date,
): AssignmentRow {
  const savedAt = now.toISOString() as IsoDateTime;
  const touched = new Set([
    ...toStore.map(({ questionId }) => questionId),
    ...toRemove,
  ]);
  draft.responses = [
    ...draft.responses.filter(
      (row) =>
        row.assignmentId !== assignment.id || !touched.has(row.questionId),
    ),
    ...toStore.map(
      ({ questionId, value }): ResponseRow => ({
        assignmentId: assignment.id,
        questionId,
        ...responseStoredAnswer.columnsOf(value),
        savedAt,
      }),
    ),
  ];
  const status: AssignmentStatus =
    toStore.length > 0 ? 'IN_PROGRESS' : assignment.status;
  const saved = {
    ...assignment,
    status,
    saveCounter: assignment.saveCounter + 1,
  };
  draft.assignments = draft.assignments.map((each) =>
    each.id === saved.id ? saved : each,
  );
  return saved;
}

/** Writes a submission: the status and the time together. The counter does not move. */
export function writeSubmission(
  draft: DemoState,
  assignment: AssignmentRow,
  now: Date,
): AssignmentRow {
  const submitted: AssignmentRow = {
    ...assignment,
    status: 'SUBMITTED',
    submittedAt: now.toISOString() as IsoDateTime,
  };
  draft.assignments = draft.assignments.map((each) =>
    each.id === submitted.id ? submitted : each,
  );
  return submitted;
}

/** Whether what is stored for an assignment is valid and complete, by the engine's one rule. */
export function submittableOf(
  state: ReadState,
  assignment: AssignmentRow,
): responseCheckSubmittable.Submittable {
  return responseCheckSubmittable.checkSubmittable(
    responseVersionIndex.indexOf(
      versionOfCycle(state, assignment.cycleId).definition,
    ),
    answersOf(state, assignment.id).map(responseStoredAnswer.storedAnswerOf),
  );
}

/**
 * Refuses a submission unless every assignment in it is valid and complete.
 * Validity is judged first, for all of them. One assignment alone is refused
 * with its own code; several together with the list for each, and nobody is
 * submitted.
 */
export function requireSubmittable(
  scope: 'ONE' | 'ALL',
  checks: ReadonlyArray<{
    readonly assignmentId: AssignmentId;
    readonly check: responseCheckSubmittable.Submittable;
  }>,
): void {
  const answers: InvalidStoredAnswer[] = checks.flatMap(
    ({ assignmentId, check }) =>
      check.verdict === 'ANSWERS_NOT_VALID'
        ? check.answers.map((answer) => ({ assignmentId, ...answer }))
        : [],
  );
  if (answers.length > 0) {
    throw refuse(
      'ASSIGNMENT_ANSWERS_NOT_VALID',
      'Some saved answers do not fit this survey. Correct or clear them, then submit again.',
      { answers },
    );
  }
  const assignments: MissingAnswers[] = checks.flatMap(
    ({ assignmentId, check }) =>
      check.verdict === 'ANSWERS_NEEDED'
        ? [{ assignmentId, questionIds: check.questionIds }]
        : [],
  );
  if (assignments.length === 0) {
    return;
  }
  throw scope === 'ONE'
    ? refuse(
        'ASSIGNMENT_ANSWERS_NEEDED',
        'Some required questions have no answer yet.',
        { assignment: assignments[0] },
      )
    : refuse(
        'REVIEW_SESSION_NOT_COMPLETE',
        'Some required questions have no answer yet. Nobody was submitted.',
        { assignments },
      );
}
