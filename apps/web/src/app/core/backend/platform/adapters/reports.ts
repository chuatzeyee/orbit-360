import {
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  type RateeReportDetail,
  type SurveyDefinition,
} from '@orbit360/contract';
import {
  reportingBoundTemplate,
  reportingReportBuilder,
  reportingSurveyShape,
  type reportingSettingsCheck,
  type reportingStoredResults,
} from '@orbit360/engine';
import { definitionOfText } from './surveys';

/**
 * The template a run is bound to, as the report read carries it. Two forms
 * are read: the definition as a document (the database before it stores
 * designs) and the definition as the canonical text with its checksum (once
 * it does).
 */
export interface WireTemplate {
  readonly templateId: string;
  readonly templateVersionId?: string;
  readonly versionId?: string;
  readonly name: string;
  readonly versionNumber?: number;
  readonly isStandard: boolean;
  readonly definition?: unknown;
  readonly definitionText?: string;
}

/** What frames every report of one run: the settings of its groups, its questionnaire and its template. */
export interface WireReportFrame {
  readonly settings: readonly reportingSettingsCheck.CheckedGroup[];
  readonly surveyVersion: { readonly canonicalText: string };
  readonly template: WireTemplate;
}

/** One reviewee's stored, already withheld results with the head of their report. */
export interface WireReport {
  readonly head: reportingReportBuilder.ReportHead;
  readonly results: reportingStoredResults.StoredResults;
}

function storedDefinitionOf(template: WireTemplate): unknown {
  if (template.definitionText === undefined) {
    return template.definition;
  }
  try {
    return JSON.parse(template.definitionText);
  } catch {
    return null;
  }
}

/**
 * The template to lay a report out with. What the database stores is not
 * trusted: the engine checks it again, and a stored design it will not take
 * is replaced by the Standard design, with the notice that says so.
 */
export function boundTemplateOf(
  template: WireTemplate,
): reportingBoundTemplate.BoundTemplate {
  const versionId = template.templateVersionId ?? template.versionId ?? '';
  if (versionId === STANDARD_REPORT_TEMPLATE_VERSION_ID) {
    return reportingBoundTemplate.STANDARD_BOUND_TEMPLATE;
  }
  return reportingBoundTemplate.boundTemplateRead(storedDefinitionOf(template), {
    templateId: template.templateId,
    templateVersionId: versionId,
    name: template.name,
    versionNumber: template.versionNumber ?? 1,
    isStandard: template.isStandard,
  } as Parameters<typeof reportingBoundTemplate.boundTemplateRead>[1]);
}

/** The frame read once for every report of a run: the questionnaire parsed, the template checked. */
export interface ReportFrame {
  readonly definition: SurveyDefinition;
  readonly settings: readonly reportingSettingsCheck.CheckedGroup[];
  readonly template: reportingBoundTemplate.BoundTemplate;
}

export function frameOf(wire: WireReportFrame): ReportFrame {
  return {
    definition: definitionOfText(wire.surveyVersion.canonicalText),
    settings: wire.settings,
    template: boundTemplateOf(wire.template),
  };
}

/**
 * One report, built by the engine from what the database released. The
 * database has already withheld what must be withheld: a group under its
 * minimum arrives bare, and nothing here can put a figure back.
 */
export function reportOf(
  frame: ReportFrame,
  wire: WireReport,
  template: reportingBoundTemplate.BoundTemplate = frame.template,
): RateeReportDetail {
  return reportingReportBuilder.buildReport(
    {
      head: wire.head,
      settings: [...frame.settings],
      shape: reportingSurveyShape.surveyShapeOf(frame.definition),
      results: wire.results,
    },
    template,
  );
}
