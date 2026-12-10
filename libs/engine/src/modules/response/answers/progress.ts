import type {
  AssignmentProgress,
  QuestionId,
  SectionProgress,
} from '@orbit360/contract';
import type { VersionIndex } from '../survey-version/version-index';
import { isAnswered } from './answer-rules';
import type { StoredAnswer } from './stored-answer';

const byQuestion = (
  stored: readonly StoredAnswer[],
): ReadonlyMap<string, StoredAnswer> =>
  new Map(stored.map((answer) => [answer.questionId, answer]));

/**
 * Progress on one assignment, for the whole and for each section in published
 * order, counted from what is stored by the rule: every question
 * answered out of every question, and beside it required questions
 * answered out of required questions, which alone decides submission. A
 * stored answer that is not valid never counts.
 */
export function progressOf(
  index: VersionIndex,
  stored: readonly StoredAnswer[],
): AssignmentProgress {
  const answers = byQuestion(stored);
  const sections = index.sections.map((section) => {
    const answered = section.questions.filter((question) =>
      isAnswered(question, answers.get(question.id)),
    );
    return {
      sectionId: section.id,
      name: section.name,
      answered: answered.filter((question) => question.isRequired).length,
      required: section.questions.filter((question) => question.isRequired)
        .length,
      answeredCount: answered.length,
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

/** The required questions that have no answer, in published order. */
export function missingRequired(
  index: VersionIndex,
  stored: readonly StoredAnswer[],
): QuestionId[] {
  const answers = byQuestion(stored);
  return index.required
    .filter((question) => !isAnswered(question, answers.get(question.id)))
    .map((question) => question.id);
}
