import {
  DESIGN_DATA_FIELDS,
  type DesignData,
  type ReportTemplateDefinition,
} from '@orbit360/contract';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../../report-template/standard-template';

/**
 * The data settings of a design as a version 1 definition: the settings,
 * field for field, under the standard template's blocks. Version 1's cell
 * rules, scoring, gate of agreed options, completeness and fit all read a
 * definition of this shape, so a design's settings go through exactly the
 * checks and the arithmetic a version 1 template's do. The blocks are the
 * standard's because they are valid under every setting; they are what the
 * classic layout is built from under a design until nothing reads it.
 */
export function layoutDefinitionOf(data: DesignData): ReportTemplateDefinition {
  return {
    schemaVersion: 1,
    blocks: STANDARD_REPORT_TEMPLATE_DEFINITION.blocks,
    parts: [],
    ...dataOnly(data),
  };
}

/** The data settings of a version 1 definition, field for field, with nothing absent made present. */
export function dataOf(definition: ReportTemplateDefinition): DesignData {
  return dataOnly(definition);
}

function dataOnly(source: DesignData): DesignData {
  return Object.fromEntries(
    DESIGN_DATA_FIELDS.flatMap((field) =>
      field in source ? [[field, source[field]]] : [],
    ),
  ) as unknown as DesignData;
}
