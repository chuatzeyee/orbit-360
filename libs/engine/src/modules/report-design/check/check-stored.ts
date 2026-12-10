import type {
  DefinitionProblem,
  RblOption,
  StoredReportDefinition,
} from '@orbit360/contract';
import { checkDefinition } from '../../report-template/definition/schema';
import { checkDesign } from './check-design';

/**
 * The one entry for a definition of either schema version: version 1 goes
 * to version 1's check, a design to the design's, and anything else is
 * refused by version 1's, which says what a definition is. A stored version
 * 1 is never turned into a design here: it is checked as what it is.
 */

export type StoredDefinitionCheck =
  | { readonly ok: true; readonly definition: StoredReportDefinition }
  | { readonly ok: false; readonly problems: readonly DefinitionProblem[] };

export interface StoredCheckOptions {
  readonly agreedOptions?: readonly RblOption[];
}

const isDesign = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  (value as { schemaVersion?: unknown }).schemaVersion === 2;

export function checkStoredDefinition(
  value: unknown,
  options: StoredCheckOptions = {},
): StoredDefinitionCheck {
  if (isDesign(value)) {
    const checked = checkDesign(value, options);
    return checked.ok ? { ok: true, definition: checked.design } : checked;
  }
  return checkDefinition(value, options);
}
