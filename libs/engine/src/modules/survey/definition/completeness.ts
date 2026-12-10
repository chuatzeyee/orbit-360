import {
  SURVEY_NOT_COMPLETE_REASONS,
  type SurveyDefinition,
  type SurveyNotCompleteDetails,
  type SurveyNotCompleteReason,
} from '@orbit360/contract';
import { checkDraft } from './draft-rules';

/**
 * The rule as a pure function: a draft is complete when
 * every item of it is valid, it has at least one section, and every section
 * has at least one question. `null` for a complete draft; otherwise the
 * details of `SURVEY_NOT_COMPLETE`, naming every check that is not met in
 * the order of the contract's reasons. Publishing asks this of
 * the stored draft, whatever was checked when it was saved.
 */
export function completenessOf(
  definition: SurveyDefinition,
): SurveyNotCompleteDetails | null {
  const { fields } = checkDraft(definition);
  const emptySectionIds = definition.sections
    .filter(({ questions }) => questions.length === 0)
    .map(({ id }) => id);
  const notMet: Readonly<Record<SurveyNotCompleteReason, boolean>> = {
    ITEM_NOT_VALID: fields.length > 0,
    NO_SECTION: definition.sections.length === 0,
    SECTION_WITHOUT_QUESTION: emptySectionIds.length > 0,
  };
  const reasons = SURVEY_NOT_COMPLETE_REASONS.filter(
    (reason) => notMet[reason],
  );
  return reasons.length === 0 ? null : { reasons, emptySectionIds, fields };
}
