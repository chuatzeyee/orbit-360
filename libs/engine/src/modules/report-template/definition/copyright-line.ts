import type { ReportTemplateDefinition } from '@orbit360/contract';

/**
 * The copyright line a definition's reports carry: its own, `null` for none.
 * The one place that reads the field.
 */
export function copyrightLineOf(
  definition: ReportTemplateDefinition,
  isStandard: boolean,
): string | null {
  if (definition.copyrightLine !== undefined) return definition.copyrightLine;
  void isStandard;
  return null;
}
