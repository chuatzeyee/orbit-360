import {
  REEL_REPORT_TEMPLATE_ID,
  REEL_REPORT_TEMPLATE_NAME,
  REEL_REPORT_TEMPLATE_VERSION_ID,
  STANDARD_REPORT_TEMPLATE_ID,
  STANDARD_REPORT_TEMPLATE_NAME,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  type IsoDateTime,
  type ReportTemplateVersionId,
} from '@orbit360/contract';
import {
  reportDesignDefaultsReelDesign,
  reportTemplateStandardTemplate,
} from '@orbit360/engine';
import type { ReportTemplateRow, ReportTemplateVersionRow } from '../state';

/**
 * The two report templates the product ships, as the demonstration begins
 * with them: the standard report, version 1 of the definition and never
 * rewritten, and the reel, a design. Each has exactly one version, with the
 * identifiers the contract fixes and the definition the engine holds.
 */

/**
 * The version a new cycle is bound to, and the seed's cycles with it: the
 * reel, the default design.
 */
export const DEFAULT_REPORT_TEMPLATE_VERSION_ID: ReportTemplateVersionId =
  REEL_REPORT_TEMPLATE_VERSION_ID;

export const seedReportTemplates = (
  setUpAt: IsoDateTime,
): readonly ReportTemplateRow[] => [
  {
    id: STANDARD_REPORT_TEMPLATE_ID,
    name: STANDARD_REPORT_TEMPLATE_NAME,
    isStandard: true,
    createdAt: setUpAt,
  },
  {
    id: REEL_REPORT_TEMPLATE_ID,
    name: REEL_REPORT_TEMPLATE_NAME,
    isStandard: false,
    description: 'The report as pages in motion',
    createdAt: setUpAt,
  },
];

export const seedReportTemplateVersions = (
  setUpAt: IsoDateTime,
): readonly ReportTemplateVersionRow[] => [
  {
    id: STANDARD_REPORT_TEMPLATE_VERSION_ID,
    templateId: STANDARD_REPORT_TEMPLATE_ID,
    versionNumber: 1,
    definition:
      reportTemplateStandardTemplate.STANDARD_REPORT_TEMPLATE_DEFINITION,
    publishedAt: setUpAt,
  },
  {
    id: REEL_REPORT_TEMPLATE_VERSION_ID,
    templateId: REEL_REPORT_TEMPLATE_ID,
    versionNumber: 1,
    definition: reportDesignDefaultsReelDesign.REEL_REPORT_DESIGN,
    publishedAt: setUpAt,
  },
];
