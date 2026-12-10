import type { SurveyDefinition, SurveyVersionDetail } from '@orbit360/contract';
import { surveyDefinitionSchema } from '@orbit360/engine';

/**
 * The questionnaire a frozen version holds. The database keeps a version as
 * the canonical text that was published; the engine reads it back, and a
 * text it cannot read is a fault, never a questionnaire with parts missing.
 */
export function definitionOfText(canonicalText: unknown): SurveyDefinition {
  let parsed: unknown;
  try {
    parsed = typeof canonicalText === 'string' ? JSON.parse(canonicalText) : null;
  } catch {
    parsed = null;
  }
  const definition = surveyDefinitionSchema.parseDefinition(parsed);
  if (definition === null) {
    throw new Error('A stored questionnaire version cannot be read.');
  }
  return definition;
}

/** One frozen version as the contract has it: the stored text read into its questionnaire. */
export function versionDetailOf(read: unknown): SurveyVersionDetail {
  const { canonicalText, ...rest } = read as Record<string, unknown>;
  return {
    ...rest,
    definition: definitionOfText(canonicalText),
  } as unknown as SurveyVersionDetail;
}
