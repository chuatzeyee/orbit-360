import type { AssignmentId, UserId } from '@orbit360/contract';
import type { AnswerColumns } from '../answers/stored-answer';
import type { AssignmentRecord } from '../assignment/assignment.mapper';
import { OPTIONS, QUESTIONS } from '../survey-version/version.fixture';

/**
 * TEST DATA ONLY: stored rows as this module's queries select them, for the
 * specs of its services. The people are those of the worked example.
 */

export const AISHA = 'e2000000-0000-4000-8000-000000000001' as UserId;
export const ASSIGNMENT_ID =
  'f0000000-0000-4000-8000-000000000001' as AssignmentId;
export const CYCLE_ID = 'e1000000-0000-4000-8000-000000000001';
export const VERSION_ID = 'e3000000-0000-4000-8000-000000000001';

/** Aisha's assignment to rate Ben as his manager, in an active cycle due on 4 Dec 2026. */
export function assignmentRecord(
  given: Partial<Omit<AssignmentRecord, 'cycle'>> & {
    readonly cycle?: Partial<AssignmentRecord['cycle']>;
  } = {},
): AssignmentRecord {
  return {
    id: ASSIGNMENT_ID,
    raterGroupType: 'MANAGER',
    status: 'PENDING',
    submittedAt: null,
    saveCounter: 0,
    ratee: { displayName: 'Ben Thorne' },
    raterGroup: { isAnonymous: false, minResponses: null },
    ...given,
    cycle: {
      id: CYCLE_ID,
      name: 'Year-end 360 review 2026',
      endDate: new Date('2026-12-04T00:00:00.000Z'),
      status: 'ACTIVE',
      surveyVersionId: VERSION_ID,
      ...given.cycle,
    },
  };
}

type AnswerRow = { readonly questionId: string } & AnswerColumns;

const answerRow = (
  questionId: string,
  given: Partial<AnswerColumns>,
): AnswerRow => ({
  questionId,
  numericValue: null,
  textValue: null,
  selectedOptionIds: null,
  ...given,
});

/** Stored answers to both required questions of the fixture version, and to one optional one. */
export const COMPLETE_ANSWERS: readonly AnswerRow[] = [
  answerRow(QUESTIONS.stars, { numericValue: 4 }),
  answerRow(QUESTIONS.several, {
    selectedOptionIds: JSON.stringify([OPTIONS.d, OPTIONS.f]),
  }),
  answerRow(QUESTIONS.comment, { textValue: 'Listening.\nAlways.' }),
];

/** A stored answer to one of the two required questions only. */
export const PARTIAL_ANSWERS: readonly AnswerRow[] = [COMPLETE_ANSWERS[0]];
