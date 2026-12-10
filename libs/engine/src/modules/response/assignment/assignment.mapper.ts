import {
  isAssignmentStatus,
  isCycleStatus,
  isId,
  isRaterGroupType,
  toIsoDateTime,
  type Answer,
  type AssignmentDetail,
  type AssignmentId,
  type AssignmentProgress,
  type AssignmentSummary,
  type CycleId,
  type DateOnly,
  type FeedbackAnonymity,
  type QuestionId,
  type RaterCycle,
  type Ratee,
  type SurveyDefinition,
  type SurveyImageForRater,
} from '@orbit360/contract';
import { narrow } from '../../../common/contract/enum-guard';
import { storedAnswerOf, type AnswerColumns } from '../answers/stored-answer';
import { dueDateOf, isOverdue } from './product-date';

/**
 * Every answer of this module about an assignment is built here, field by
 * field, to a contract type. Each type has one reader, the rater the
 * assignment belongs to. A stored value outside its set is a fault that
 * names the table and the column and never the assignment, whose identifier
 * in a log line would point at a rater.
 */

/** The columns the mappers and the services read of an assignment and what is joined to it. */
export const ASSIGNMENT_COLUMNS = {
  id: true,
  raterGroupType: true,
  status: true,
  submittedAt: true,
  saveCounter: true,
  cycle: {
    select: {
      id: true,
      name: true,
      endDate: true,
      status: true,
      surveyVersionId: true,
    },
  },
  ratee: { select: { displayName: true } },
  raterGroup: { select: { isAnonymous: true, minResponses: true } },
} as const;

export interface CycleRecord {
  readonly id: string;
  readonly name: string;
  readonly endDate: Date;
  readonly status: string;
  readonly surveyVersionId: string;
}

export interface RateeRecord {
  readonly displayName: string;
}

export interface RaterGroupRecord {
  readonly isAnonymous: boolean;
  readonly minResponses: number | null;
}

/** An assignment as `ASSIGNMENT_COLUMNS` selects it. */
export interface AssignmentRecord {
  readonly id: string;
  readonly raterGroupType: string;
  readonly status: string;
  readonly submittedAt: Date | null;
  readonly saveCounter: number;
  readonly cycle: CycleRecord;
  readonly ratee: RateeRecord;
  readonly raterGroup: RaterGroupRecord;
}

/** What a summary says that no row of the assignment holds. */
export interface SummaryFacts {
  /** The title in the survey version the cycle is bound to. */
  readonly surveyTitle: string;
  readonly progress: AssignmentProgress;
  /** The calendar date in product time that `isOverdue` is decided by. */
  readonly today: DateOnly;
}

export function toRaterCycle(cycle: CycleRecord): RaterCycle {
  return {
    id: narrow(isId<CycleId>, cycle.id, 'cycles.id', cycle.id),
    name: cycle.name,
    dueDate: dueDateOf(cycle.endDate),
    status: narrow(isCycleStatus, cycle.status, 'cycles.status', cycle.id),
  };
}

/** The ratee as their rater is shown them: a name, and no identifier. */
export function toRatee(ratee: RateeRecord): Ratee {
  return {
    displayName: ratee.displayName,
    jobTitle: null,
    division: null,
  };
}

/** The cycle's own settings for the assignment's rater group; nothing a request says can alter them. */
export function toAnonymity(group: RaterGroupRecord): FeedbackAnonymity {
  return {
    isAnonymous: group.isAnonymous,
    minimum: group.minResponses,
  };
}

/** One stored answer as its rater is sent it: exactly one value, the other two `null`. */
export function toAnswer(
  row: { readonly questionId: string } & AnswerColumns,
): Answer {
  const { value } = storedAnswerOf(row);
  return {
    questionId: narrow(
      isId<QuestionId>,
      row.questionId,
      'responses.question_id',
    ),
    numericValue: value.kind === 'RATING' ? value.numericValue : null,
    textValue: value.kind === 'COMMENT' ? value.textValue : null,
    selectedOptionIds:
      value.kind === 'OPTIONS' ? value.selectedOptionIds : null,
  };
}

export function toAssignmentSummary(
  record: AssignmentRecord,
  facts: SummaryFacts,
): AssignmentSummary {
  const cycle = toRaterCycle(record.cycle);
  const status = narrow(
    isAssignmentStatus,
    record.status,
    'assignments.status',
  );
  return {
    id: narrow(isId<AssignmentId>, record.id, 'assignments.id'),
    cycle,
    surveyTitle: facts.surveyTitle,
    ratee: toRatee(record.ratee),
    raterGroupType: narrow(
      isRaterGroupType,
      record.raterGroupType,
      'assignments.rater_group_type',
    ),
    anonymity: toAnonymity(record.raterGroup),
    status,
    submittedAt: record.submittedAt && toIsoDateTime(record.submittedAt),
    isOverdue: isOverdue(facts.today, cycle, status === 'SUBMITTED'),
    progress: facts.progress,
  };
}

export function toAssignmentDetail(
  record: AssignmentRecord,
  facts: Omit<SummaryFacts, 'surveyTitle'> & {
    /** The survey version as its reader returned it: passed on untouched. */
    readonly survey: SurveyDefinition;
    readonly answers: ReadonlyArray<
      { readonly questionId: string } & AnswerColumns
    >;
    /** The survey's pictures as they stand now, for the items of `survey`. */
    readonly images: readonly SurveyImageForRater[];
  },
): AssignmentDetail {
  const summary = toAssignmentSummary(record, {
    surveyTitle: facts.survey.title,
    progress: facts.progress,
    today: facts.today,
  });
  return {
    id: summary.id,
    cycle: summary.cycle,
    surveyTitle: summary.surveyTitle,
    ratee: summary.ratee,
    raterGroupType: summary.raterGroupType,
    anonymity: summary.anonymity,
    status: summary.status,
    submittedAt: summary.submittedAt,
    isOverdue: summary.isOverdue,
    progress: summary.progress,
    saveCounter: record.saveCounter,
    survey: facts.survey,
    answers: facts.answers.map(toAnswer),
    images: facts.images,
  };
}
