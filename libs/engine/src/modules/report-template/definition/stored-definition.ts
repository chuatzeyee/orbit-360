import type { StoredReportDefinition } from '@orbit360/contract';
import { checkStoredDefinition } from '../../report-design/check/check-stored';

/**
 * A stored definition of either schema version, read back: parsed and checked against the schema. One
 * that no longer passes is a fault, never repaired.
 */
export function storedDefinition(
  json: string,
  record: string,
): StoredReportDefinition {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error(`The definition of ${record} is not well-formed JSON.`);
  }
  const checked = checkStoredDefinition(value);
  if (!checked.ok) {
    throw new Error(`The definition of ${record} does not pass the schema.`);
  }
  return checked.definition;
}
