import type { ReportGroupAtRisk } from '@orbit360/contract';
import { RATER_GROUP_WORD } from '../users/stand-ins';
import { AT_RISK } from './dashboard-words';

/** One group of a ratee in words, by its class. */
export function riskWords(group: ReportGroupAtRisk): string {
  const word = RATER_GROUP_WORD[group.raterGroupType];
  switch (group.risk) {
    case 'AT_RISK':
      return AT_RISK.atRisk(word, group.submittedCount, group.assignedCount);
    case 'TOO_FEW_ASKED':
      return AT_RISK.tooFewAsked(word, group.assignedCount);
    case 'TOO_FEW_ABLE':
      return AT_RISK.tooFewAble(word, group.reachableCount);
  }
}
