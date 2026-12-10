import type { AnswerChange, RefusedAnswer } from '@orbit360/contract';
import { judgeChange } from '../answers/answer-rules';
import type { AnswerValue } from '../answers/stored-answer';
import type { VersionIndex } from '../survey-version/version-index';

/** The changes sent for one assignment, each judged by the answer rules and sorted by what becomes of it. */
export interface SortedChanges {
  readonly refused: RefusedAnswer[];
  readonly toStore: Array<{
    readonly questionId: string;
    readonly value: AnswerValue;
  }>;
  readonly toRemove: string[];
}

/** Judges every change by the rule and sorts it into refused, to store and to remove, keeping the order sent. */
export function sortChanges(
  index: VersionIndex,
  changes: readonly AnswerChange[],
): SortedChanges {
  const judged = changes.map((change) => ({
    questionId: change.questionId,
    judgement: judgeChange(index, change),
  }));
  return {
    refused: judged.flatMap(({ questionId, judgement }) =>
      judgement.outcome === 'REFUSE'
        ? [{ questionId, reason: judgement.reason }]
        : [],
    ),
    toStore: judged.flatMap(({ questionId, judgement }) =>
      judgement.outcome === 'STORE'
        ? [{ questionId, value: judgement.value }]
        : [],
    ),
    toRemove: judged.flatMap(({ questionId, judgement }) =>
      judgement.outcome === 'REMOVE' ? [questionId] : [],
    ),
  };
}
