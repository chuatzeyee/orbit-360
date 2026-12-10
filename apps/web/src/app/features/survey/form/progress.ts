import type {
  AssignmentProgress,
  QuestionId,
  QuestionProgress,
  RequiredProgress,
  SectionProgress,
  SurveyDefinition,
  SurveyQuestion,
  SurveySection,
} from '@orbit360/contract';
import { type AnswerValue, isAnswered } from './answers';

/** The value a form holds for a question: `NO_ANSWER` where it holds none. */
export type ValueOf = (questionId: QuestionId) => AnswerValue;

/** The required questions of one section that have no answer. */
export interface MissingInSection {
  readonly section: SurveySection;
  readonly questions: readonly SurveyQuestion[];
}

/**
 * Progress for the whole and for each section, counted from what is on screen by
 * Every question answered out of every question, which is what the rater is
 * shown, and required questions answered out of required questions, which
 * alone decides submission. It has the shape of the figure the server counts from
 * what is stored, so the two can be shown the same way.
 */
export function progressOf(
  survey: SurveyDefinition,
  value: ValueOf,
): AssignmentProgress {
  const sections = survey.sections.map((section): SectionProgress => {
    const given = section.questions.filter((q) => isAnswered(q, value(q.id)));
    return {
      sectionId: section.id,
      name: section.name,
      answered: given.filter((q) => q.isRequired).length,
      required: section.questions.filter((q) => q.isRequired).length,
      answeredCount: given.length,
      questionCount: section.questions.length,
    };
  });
  const sum = (part: (section: SectionProgress) => number): number =>
    sections.reduce((all, section) => all + part(section), 0);
  return {
    answered: sum((section) => section.answered),
    required: sum((section) => section.required),
    answeredCount: sum((section) => section.answeredCount),
    questionCount: sum((section) => section.questionCount),
    sections,
  };
}

/** Every required answer is in. True where nothing is required. */
export function isComplete(count: RequiredProgress): boolean {
  return count.answered === count.required;
}

/** Every question is answered, optional ones included. */
export function isAllAnswered(count: QuestionProgress): boolean {
  return count.answeredCount === count.questionCount;
}

/** The share of every question answered, 0 to 100, for drawing. */
export function answeredShare(count: QuestionProgress): number {
  return count.questionCount > 0
    ? Math.min(100, (count.answeredCount / count.questionCount) * 100)
    : 0;
}

/** The required questions without an answer, under their sections, in published order. */
export function missingBySection(
  survey: SurveyDefinition,
  value: ValueOf,
): readonly MissingInSection[] {
  return survey.sections
    .map((section) => ({
      section,
      questions: section.questions.filter(
        (q) => q.isRequired && !isAnswered(q, value(q.id)),
      ),
    }))
    .filter(({ questions }) => questions.length > 0);
}

/** The optional questions without an answer, under their sections, in published order. */
export function optionalBySection(
  survey: SurveyDefinition,
  value: ValueOf,
): readonly MissingInSection[] {
  return survey.sections
    .map((section) => ({
      section,
      questions: section.questions.filter(
        (q) => !q.isRequired && !isAnswered(q, value(q.id)),
      ),
    }))
    .filter(({ questions }) => questions.length > 0);
}

/** The optional questions that have no answer, in published order. */
export function optionalUnanswered(
  survey: SurveyDefinition,
  value: ValueOf,
): readonly SurveyQuestion[] {
  return survey.sections
    .flatMap((section) => section.questions)
    .filter((q) => !q.isRequired && !isAnswered(q, value(q.id)));
}
