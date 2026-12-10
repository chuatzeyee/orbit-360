import {
  isId,
  toIsoDateTime,
  type AssignmentSummary,
  type DateOnly,
  type IsoDateTime,
  type RaterCycle,
  type ReviewSessionDetail,
  type ReviewSessionId,
  type ReviewSessionMemberDetail,
  type ReviewSessionMemberSummary,
  type ReviewSessionSummary,
  type SurveyDefinition,
  type SurveyImageForRater,
} from '@orbit360/contract';
import { StoredValueFault, narrow } from '../../../common/contract/enum-guard';
import { progressOf } from '../answers/progress';
import { storedAnswerOf, type AnswerColumns } from '../answers/stored-answer';
import {
  ASSIGNMENT_COLUMNS,
  toAnswer,
  toAssignmentSummary,
  toRaterCycle,
  type AssignmentRecord,
  type CycleRecord,
} from '../assignment/assignment.mapper';
import { indexOf } from '../survey-version/version-index';
import { lastOf, stateOf } from './review-session.state';

/**
 * Every answer of this module about a review session is built here, field
 * by field, to a contract type, over the mappers for the cycle, the
 * ratee, how the feedback is shown and an answer. Each type has one reader,
 * the rater the review session belongs to. Nothing of a review session but
 * its identifier is sent: not its rater, not when it was made, not whether
 * the grouping was adjusted by hand.
 */

/** The columns the mappers and the service read of a review session, its cycle and its members. */
export const REVIEW_SESSION_COLUMNS = {
  id: true,
  cycle: { select: ASSIGNMENT_COLUMNS.cycle.select },
  assignments: { select: { ...ASSIGNMENT_COLUMNS, sessionPosition: true } },
} as const;

/** A member assignment as `REVIEW_SESSION_COLUMNS` selects it. */
export interface MemberRecord extends AssignmentRecord {
  readonly sessionPosition: number | null;
}

/** A review session as `REVIEW_SESSION_COLUMNS` selects it. */
export interface ReviewSessionRecord {
  readonly id: string;
  readonly cycle: CycleRecord;
  readonly assignments: readonly MemberRecord[];
}

/** One stored answer of a member, read whole, with the time it was saved. */
export type SavedAnswerRow = { readonly questionId: string } & AnswerColumns & {
    readonly savedAt: Date;
  };

/** One member as the landing page and the form are both told of it. */
export interface MemberFacts {
  /** The member's assignment as the mapper built it: every field of a member is taken from here. */
  readonly summary: AssignmentSummary;
  /** `assignments.session_position`: 1 to 5. */
  readonly position: number;
  /** When the latest of this member's stored answers was saved. */
  readonly lastSavedAt: IsoDateTime | null;
}

/** What a review session's summary is built from. */
export interface ReviewSessionFacts {
  readonly id: string;
  readonly cycle: RaterCycle;
  /** The title in the survey version the cycle is bound to. */
  readonly surveyTitle: string;
  readonly members: readonly MemberFacts[];
}

/**
 * The stored position of a member. A member without one is a fault that
 * names the column and never the assignment, which would point at a rater.
 */
export function positionOf(sessionPosition: number | null): number {
  if (sessionPosition === null) {
    throw new StoredValueFault('assignments.session_position');
  }
  return sessionPosition;
}

const inPositionOrder = <Member extends MemberFacts>(
  members: readonly Member[],
): Member[] => [...members].sort((a, b) => a.position - b.position);

export function toMemberSummary(
  member: MemberFacts,
): ReviewSessionMemberSummary {
  const { summary } = member;
  return {
    assignmentId: summary.id,
    position: member.position,
    ratee: summary.ratee,
    raterGroupType: summary.raterGroupType,
    anonymity: summary.anonymity,
    status: summary.status,
    submittedAt: summary.submittedAt,
    progress: summary.progress,
  };
}

/**
 * A review session as the landing page shows it. Its state, its counts and
 * its two times are worked out here from its members and stored nowhere.
 * This is the one place the counts are added up.
 */
export function toReviewSessionSummary(
  facts: ReviewSessionFacts,
): ReviewSessionSummary {
  const members = inPositionOrder(facts.members);
  const summaries = members.map(({ summary }) => summary);
  return {
    id: narrow(isId<ReviewSessionId>, facts.id, 'review_sessions.id'),
    cycle: facts.cycle,
    surveyTitle: facts.surveyTitle,
    state: stateOf(summaries.map(({ status }) => status)),
    // The rule, decided for each member: one of them still to do is enough.
    isOverdue: summaries.some(({ isOverdue }) => isOverdue),
    progress: {
      answered: summaries.reduce((sum, one) => sum + one.progress.answered, 0),
      required: summaries.reduce((sum, one) => sum + one.progress.required, 0),
      answeredCount: summaries.reduce(
        (sum, one) => sum + one.progress.answeredCount,
        0,
      ),
      questionCount: summaries.reduce(
        (sum, one) => sum + one.progress.questionCount,
        0,
      ),
    },
    lastSubmittedAt: lastOf(summaries.map(({ submittedAt }) => submittedAt)),
    lastSavedAt: lastOf(members.map(({ lastSavedAt }) => lastSavedAt)),
    members: members.map(toMemberSummary),
  };
}

interface MemberDetailFacts extends MemberFacts {
  readonly saveCounter: number;
  readonly answers: readonly SavedAnswerRow[];
}

/**
 * One member of an opened review session. What was saved and never
 * submitted is not sent again once the cycle is no longer active; the count
 * is given all the same.
 */
export function toMemberDetail(
  member: MemberDetailFacts,
): ReviewSessionMemberDetail {
  const summary = toMemberSummary(member);
  const isWithheld =
    member.summary.cycle.status !== 'ACTIVE' && summary.status !== 'SUBMITTED';
  return {
    assignmentId: summary.assignmentId,
    position: summary.position,
    ratee: summary.ratee,
    raterGroupType: summary.raterGroupType,
    anonymity: summary.anonymity,
    status: summary.status,
    submittedAt: summary.submittedAt,
    progress: summary.progress,
    saveCounter: member.saveCounter,
    answers: isWithheld ? [] : member.answers.map(toAnswer),
  };
}

/**
 * A review session opened by its rater: the survey version once, as its
 * reader returned it, and every member with its own answers and its own
 * save counter.
 */
export function toReviewSessionDetail(
  record: ReviewSessionRecord,
  facts: {
    /** Passed on untouched. */
    readonly survey: SurveyDefinition;
    /** The stored answers of the members, by assignment. */
    readonly answers: ReadonlyMap<string, readonly SavedAnswerRow[]>;
    /** The calendar date in product time that `isOverdue` is decided by. */
    readonly today: DateOnly;
    /** The survey's pictures as they stand now, for the items of `survey`. */
    readonly images: readonly SurveyImageForRater[];
  },
): ReviewSessionDetail {
  const index = indexOf(facts.survey);
  const members = inPositionOrder(
    record.assignments.map((assignment): MemberDetailFacts => {
      const answers = facts.answers.get(assignment.id) ?? [];
      return {
        summary: toAssignmentSummary(assignment, {
          surveyTitle: facts.survey.title,
          // Counted from what is stored, even where the answers are not sent.
          progress: progressOf(index, answers.map(storedAnswerOf)),
          today: facts.today,
        }),
        position: positionOf(assignment.sessionPosition),
        lastSavedAt: lastOf(
          answers.map(({ savedAt }) => toIsoDateTime(savedAt)),
        ),
        saveCounter: assignment.saveCounter,
        answers,
      };
    }),
  );
  const summary = toReviewSessionSummary({
    id: record.id,
    cycle: toRaterCycle(record.cycle),
    surveyTitle: facts.survey.title,
    members,
  });
  return {
    id: summary.id,
    cycle: summary.cycle,
    surveyTitle: summary.surveyTitle,
    state: summary.state,
    isOverdue: summary.isOverdue,
    progress: summary.progress,
    lastSubmittedAt: summary.lastSubmittedAt,
    lastSavedAt: summary.lastSavedAt,
    survey: facts.survey,
    members: members.map(toMemberDetail),
    images: facts.images,
  };
}
