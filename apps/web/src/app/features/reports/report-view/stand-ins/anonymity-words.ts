//
// What a report says about anonymity, word for word as the reporting feature have it. The only number any of them carries is
// the cycle's own minimum for the group, written as a word.
import type {
  AnonymousGroupType,
  IdentifiedGroupType,
  OtherGroupType,
  WithheldReason,
} from '@orbit360/contract';
import { numberWord } from '../format-figure';
import { GROUP_IN_A_SENTENCE, GROUP_NAME } from './group-words';

/** The words that stand in the place of a result that is not shown. */
export const NOT_SHOWN = 'Not shown';

/** Added to the first not-shown notice among the comments. */
export const NOT_AN_ERROR =
  'This is not an error, and nothing is missing from the report.';

export const MANAGER_IS_NAMED =
  "A manager's feedback is always shown with the manager's name.";

/**
 * Why a group, or a question within a shown group, is not shown. The sentence for a
 * group is the same whether nobody, one person or two responded, and whether or not
 * anybody was asked.
 */
export function notShownReason(
  group: AnonymousGroupType,
  reason: WithheldReason,
  minimum: number,
): string {
  const fewer = `Fewer than ${numberWord(minimum)} ${GROUP_IN_A_SENTENCE[group]}`;
  return reason === 'TOO_FEW_RESPONSES'
    ? `${fewer} responded, so nothing from this group is shown.`
    : `${fewer} answered this question.`;
}

/** Beside a combined figure that leaves a group out. */
export function notIncluded(group: OtherGroupType): string {
  return group === 'MANAGER'
    ? 'The manager is not included.'
    : `${GROUP_NAME[group]} are not included.`;
}

/** In the place of an identified group whose rater submitted nothing. */
export function noResponse(group: IdentifiedGroupType): string {
  return group === 'SELF'
    ? 'No self-assessment was submitted.'
    : "No manager's feedback was submitted.";
}

/** The rule for the anonymous groups a cycle uses, with the cycle's own minimum. */
export function shownOnlyAsAGroup(
  groups: readonly AnonymousGroupType[],
  minimum: number,
): string {
  const from = groups
    .map((group) => `from ${GROUP_IN_A_SENTENCE[group]}`)
    .join(' and ');
  return `Feedback ${from} is shown only as a group, and only when at least ${numberWord(minimum)} people in the group respond.`;
}
