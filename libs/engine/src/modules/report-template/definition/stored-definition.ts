import type { ReportTemplateDefinition } from '@orbit360/contract';
import { checkDefinition } from './schema';

/**
 * A stored definition, read back: parsed and checked against the schema. One
 * that no longer passes is a fault, never repaired.
 */
export function storedDefinition(
  json: string,
  record: string,
): ReportTemplateDefinition {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error(`The definition of ${record} is not well-formed JSON.`);
  }
  const checked = checkDefinition(value);
  if (!checked.ok) {
    throw new Error(`The definition of ${record} does not pass the schema.`);
  }
  return checked.definition;
}
