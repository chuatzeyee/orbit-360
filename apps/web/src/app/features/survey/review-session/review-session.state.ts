import {
  type AssignmentId,
  type AssignmentProgress,
  type AssignmentStatus,
  type CycleStatus,
  type FeedbackAnonymity,
  type IsoDateTime,
  type QuestionId,
  type RaterGroupType,
  type RequiredProgress,
  type SectionId,
  type SectionProgress,
  type SurveyDefinition,
  type SurveyQuestion,
  type SurveySection,
  isId,
} from '@orbit360/contract';
import type { Who } from '../../../shared/ui';
import { isAnswered } from '../form/answers';
import { type ValueOf, isComplete, progressOf } from '../form/progress';
import { answeredForAll, stillNeededFor } from './words';

// Everything the form of a review session shows that is worked out and not held: pure functions of the survey version and of the answers on
// screen. What counts as answered is the single-reviewee form's rule, so the two forms
// and the server cannot count differently.

/** The three conditions a reviewee can be in on the form. */
export type RevieweeCondition =
  | 'EDITABLE'
  | 'SUBMITTED'
  | 'CLOSED_NOT_SUBMITTED';

/** One member of the review session as the form holds it. It is known by its assignment. */
export interface Reviewee {
  readonly assignmentId: AssignmentId;
  /** The stored position, which fixes the column and the reviewee colour. */
  readonly position: Who;
  /** The display name in full. */
  readonly name: string;
  readonly raterGroupType: RaterGroupType;
  readonly anonymity: FeedbackAnonymity;
  readonly condition: RevieweeCondition;
  readonly submittedAt: IsoDateTime | null;
  /** The value on screen for a question. */
  readonly value: ValueOf;
}

/** One required answer that is missing: which question, in which section, for whom. */
export interface Gap {
  readonly section: SurveySection;
  readonly question: SurveyQuestion;
  /** The question's place in the whole form, counted from 1. */
  readonly number: number;
  readonly reviewee: Reviewee;
}

export function conditionOf(
  cycle: CycleStatus,
  status: AssignmentStatus,
): RevieweeCondition {
  if (status === 'SUBMITTED') {
    return 'SUBMITTED';
  }
  return cycle === 'ACTIVE' ? 'EDITABLE' : 'CLOSED_NOT_SUBMITTED';
}

/** A reviewee's counts, of every question answered and of required ones, from what is on screen. */
export function countOf(
  survey: SurveyDefinition,
  reviewee: Reviewee,
): AssignmentProgress {
  return progressOf(survey, reviewee.value);
}

function summed(counts: readonly RequiredProgress[]): RequiredProgress {
  return {
    answered: counts.reduce((sum, count) => sum + count.answered, 0),
    required: counts.reduce((sum, count) => sum + count.required, 0),
  };
}

function editable(reviewees: readonly Reviewee[]): readonly Reviewee[] {
  return reviewees.filter((reviewee) => reviewee.condition === 'EDITABLE');
}

/** Across the reviewees not yet submitted: what is answered, out of what is required. */
export function stillToGo(
  survey: SurveyDefinition,
  reviewees: readonly Reviewee[],
): RequiredProgress {
  return summed(editable(reviewees).map((r) => countOf(survey, r)));
}

/** Each section's answers given across all the reviewees, every one and the required ones, for the list of sections. */
export function sectionsAcross(
  survey: SurveyDefinition,
  reviewees: readonly Reviewee[],
): readonly SectionProgress[] {
  const counts = reviewees.map((reviewee) => countOf(survey, reviewee));
  return survey.sections.map((section, index) => {
    const ofSection = counts.map((count) => count.sections[index]);
    return {
      sectionId: section.id,
      name: section.name,
      ...summed(ofSection),
      answeredCount: ofSection.reduce((sum, one) => sum + one.answeredCount, 0),
      questionCount: ofSection.reduce((sum, one) => sum + one.questionCount, 0),
    };
  });
}

/** "A", "A and B", "A, B and C". */
export function namesInWords(names: readonly string[]): string {
  return names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * What stands after "Required." or "Optional.": who still lacks an
 * answer among the reviewees who can still be given one, or that everybody has one.
 */
export function questionState(
  question: SurveyQuestion,
  reviewees: readonly Reviewee[],
): { readonly words: string; readonly allIn: boolean } {
  if (!question.isRequired) {
    return {
      words:
        question.type === 'TEXT' ? 'Written separately for each person.' : '',
      allIn: false,
    };
  }
  const waiting = editable(reviewees);
  if (waiting.length === 0) {
    return { words: '', allIn: false };
  }
  const lacking = waiting.filter(
    (reviewee) => !isAnswered(question, reviewee.value(question.id)),
  );
  return lacking.length === 0
    ? { words: answeredForAll(reviewees.length), allIn: true }
    : {
        words: stillNeededFor(namesInWords(lacking.map((r) => r.name))),
        allIn: false,
      };
}

/**
 * The required answers that are missing for the reviewees who can still be given
 * them, question by question and, within a question, reviewee by reviewee. `within` narrows the list to one section or to one reviewee.
 */
export function gapsOf(
  survey: SurveyDefinition,
  reviewees: readonly Reviewee[],
  within: {
    readonly sectionId?: SectionId;
    readonly assignmentId?: AssignmentId;
  } = {},
): readonly Gap[] {
  const asked = editable(reviewees).filter(
    (reviewee) =>
      within.assignmentId === undefined ||
      reviewee.assignmentId === within.assignmentId,
  );
  let number = 0;
  return survey.sections.flatMap((section) =>
    section.questions.flatMap((question) => {
      number += 1;
      const here = number;
      if (
        !question.isRequired ||
        (within.sectionId !== undefined && section.id !== within.sectionId)
      ) {
        return [];
      }
      return asked
        .filter(
          (reviewee) => !isAnswered(question, reviewee.value(question.id)),
        )
        .map((reviewee) => ({ section, question, number: here, reviewee }));
    }),
  );
}

/** One optional question left without an answer, and for whom. */
export interface OptionalGap {
  readonly section: SurveySection;
  readonly question: SurveyQuestion;
  /** The question's place in the whole form, counted from 1. */
  readonly number: number;
  /** The reviewees who can still be given an answer and have none, in their order. */
  readonly lacking: readonly Reviewee[];
}

/**
 * The optional questions without an answer for one or more of the reviewees who can
 * still be given one, question by question. `within` narrows the list to one section
 * or to some reviewees.
 */
export function optionalGapsOf(
  survey: SurveyDefinition,
  reviewees: readonly Reviewee[],
  within: {
    readonly sectionId?: SectionId;
    readonly assignmentIds?: readonly AssignmentId[];
  } = {},
): readonly OptionalGap[] {
  const asked = editable(reviewees).filter(
    (reviewee) =>
      within.assignmentIds === undefined ||
      within.assignmentIds.includes(reviewee.assignmentId),
  );
  let number = 0;
  return survey.sections.flatMap((section) =>
    section.questions.flatMap((question): OptionalGap[] => {
      number += 1;
      if (
        question.isRequired ||
        (within.sectionId !== undefined && section.id !== within.sectionId)
      ) {
        return [];
      }
      const lacking = asked.filter(
        (reviewee) => !isAnswered(question, reviewee.value(question.id)),
      );
      return lacking.length > 0 ? [{ section, question, number, lacking }] : [];
    }),
  );
}

/** A reviewee's first unanswered required question; null where every one is in. */
export function firstGap(
  survey: SurveyDefinition,
  reviewee: Reviewee,
): Gap | null {
  return (
    gapsOf(survey, [reviewee], { assignmentId: reviewee.assignmentId })[0] ??
    null
  );
}

/** Every required answer for this reviewee is in. */
export function isCompleteFor(
  survey: SurveyDefinition,
  reviewee: Reviewee,
): boolean {
  return isComplete(countOf(survey, reviewee));
}

/**
 * "Submit feedback" is available when somebody is still to be submitted and every
 * such reviewee is complete; it waits for nobody who is already submitted.
 */
export function canSubmitAll(
  survey: SurveyDefinition,
  reviewees: readonly Reviewee[],
): boolean {
  const waiting = editable(reviewees);
  return waiting.length > 0 && waiting.every((r) => isCompleteFor(survey, r));
}

// An identifier holds 36 characters, so the two are told apart by length alone.
const FIELD = /^answer-(.{36})-(.{36})$/;

/** The `id` of one reviewee's input for one question, which a link of the list of missing answers leads to. */
export function fieldIdOf(
  assignmentId: AssignmentId,
  questionId: QuestionId,
): string {
  return `answer-${assignmentId}-${questionId}`;
}

/** The reviewee and the question an `id` of `fieldIdOf` names; null for any other. */
export function parseFieldId(fieldId: string): {
  readonly assignmentId: AssignmentId;
  readonly questionId: QuestionId;
} | null {
  const [, assignmentId, questionId] = FIELD.exec(fieldId) ?? [];
  return isId<AssignmentId>(assignmentId) && isId<QuestionId>(questionId)
    ? { assignmentId, questionId }
    : null;
}
