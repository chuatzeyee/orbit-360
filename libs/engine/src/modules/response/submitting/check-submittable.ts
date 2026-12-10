import {
  isId,
  type InvalidStoredAnswer,
  type QuestionId,
} from '@orbit360/contract';
import { narrow } from '../../../common/contract/enum-guard';
import { judgeStored } from '../answers/answer-rules';
import { missingRequired } from '../answers/progress';
import type { StoredAnswer } from '../answers/stored-answer';
import type { VersionIndex } from '../survey-version/version-index';

/**
 * Whether what is stored for one assignment can be submitted.
 * Validity is judged before completeness: a stored answer that does not fit
 * the survey version is reported first, and what is missing by the next
 * submission. A verdict holds questions and
 * reasons and nothing of any answer.
 */
export type Submittable =
  | { readonly verdict: 'SUBMITTABLE' }
  | {
      readonly verdict: 'ANSWERS_NOT_VALID';
      /** Every stored answer at fault. */
      readonly answers: ReadonlyArray<
        Omit<InvalidStoredAnswer, 'assignmentId'>
      >;
    }
  | {
      readonly verdict: 'ANSWERS_NEEDED';
      /** The required questions without an answer, in published order. */
      readonly questionIds: readonly QuestionId[];
    };

export function checkSubmittable(
  index: VersionIndex,
  stored: readonly StoredAnswer[],
): Submittable {
  const notValid = stored.flatMap((answer) => {
    const reason = judgeStored(index, answer);
    return reason === null
      ? []
      : [
          {
            questionId: narrow(
              isId<QuestionId>,
              answer.questionId,
              'responses.question_id',
            ),
            reason,
          },
        ];
  });
  if (notValid.length > 0) {
    return { verdict: 'ANSWERS_NOT_VALID', answers: notValid };
  }
  const questionIds = missingRequired(index, stored);
  return questionIds.length > 0
    ? { verdict: 'ANSWERS_NEEDED', questionIds }
    : { verdict: 'SUBMITTABLE' };
}
