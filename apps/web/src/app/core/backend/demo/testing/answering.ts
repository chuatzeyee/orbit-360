import type {
  AnswerChange,
  AssignmentDetail,
  CycleAssignmentSummary,
  Page,
  SurveyDefinition,
} from '@orbit360/contract';
import { PEOPLE, type Harness, type PersonKey } from './harness';

/** What the specs of answering and of the cycle's life share: filling a form in as one of the invented people. */

const BLANK = { numericValue: null, textValue: null, selectedOptionIds: null };

/** How a spec chooses the answers of one form: where on each scale, and the words of each comment. */
export interface Answering {
  /** 0 for the lowest value of every scale, 1 for the highest. */
  readonly level: 0 | 1;
  readonly comment: string;
}

/** An answer to every question of the questionnaire, required or not. */
export function answersTo(
  survey: SurveyDefinition,
  { level, comment }: Answering,
): AnswerChange[] {
  return survey.sections
    .flatMap((section) => section.questions)
    .map((question): AnswerChange => {
      switch (question.type) {
        case 'RATING':
          return {
            ...BLANK,
            questionId: question.id,
            numericValue: level === 0 ? question.scale.min : question.scale.max,
          };
        case 'MCQ':
          return {
            ...BLANK,
            questionId: question.id,
            selectedOptionIds: [question.options[0].id],
          };
        default:
          return { ...BLANK, questionId: question.id, textValue: comment };
      }
    });
}

/** The assignments of a cycle that one person is to fill in, as an administrator lists them. */
export function assignmentsOfRater(
  demo: Harness,
  cycleId: string,
  rater: PersonKey,
): readonly CycleAssignmentSummary[] {
  return demo
    .as('priya')
    .get<
      Page<CycleAssignmentSummary>
    >(`/cycles/${cycleId}/assignments?raterId=${PEOPLE[rater].id}&pageSize=100`)
    .data.items;
}

/** Signs in as the rater, fills in the whole form of one assignment and submits it. */
export function fillInAndSubmit(
  demo: Harness,
  rater: PersonKey,
  assignmentId: string,
  answering: Answering,
): void {
  demo.as(rater);
  const address = `/assignments/${assignmentId}`;
  const detail = demo.get<AssignmentDetail>(address);
  if (detail.status !== 200) {
    throw new Error(`${rater} could not open ${assignmentId}.`);
  }
  const saved = demo.patch<{ saveCounter: number }>(`${address}/answers`, {
    saveCounter: detail.data.saveCounter,
    answers: answersTo(detail.data.survey, answering),
  });
  const submitted = demo.post(`${address}/submit`, {
    saveCounter: saved.data.saveCounter,
  });
  if (submitted.status !== 200) {
    throw new Error(`${rater} could not submit ${assignmentId}.`);
  }
}
