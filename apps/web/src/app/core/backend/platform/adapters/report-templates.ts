import type {
  DefinitionProblem,
  PersonRef,
  ReportTemplateDefinition,
  ReportTemplateDetail,
  ReportTemplateSummary,
  ReportTemplateVersionDetail,
  ReportTemplateVersionSummary,
  StoredReportDefinition,
  SurveyDefinition,
} from '@orbit360/contract';
import {
  reportDesignCheckCheckStored,
  reportDesignCheckDesignCompleteness,
  reportDesignMigrateLayoutDefinition,
  reportTemplateBuilt,
  reportTemplateCanonical,
  reportTemplateCompleteness,
  reportTemplateCopyrightLine,
} from '@orbit360/engine';
import { validationFailed } from '../../demo/answers';

/** A template as the database lists it. The contract's summary, and what the platform adds. */
export interface WireTemplateSummary extends ReportTemplateSummary {
  readonly isReadOnly: boolean;
  readonly versionCount: number;
  readonly createdAt: string;
}

export interface WireVersionSummary extends ReportTemplateVersionSummary {
  readonly templateId: string;
  readonly schemaVersion: number;
  readonly minResponses: number;
  readonly checkedSurveyVersionId: string | null;
}

export interface WireTemplateDetail extends WireTemplateSummary {
  readonly editCounter: number;
  readonly draft: {
    readonly definitionText: string;
    readonly editCounter: number;
  } | null;
  readonly versions: readonly WireVersionSummary[];
  readonly createdBy: PersonRef | null;
}

export interface WireTemplateVersion extends WireVersionSummary {
  readonly templateName: string;
  readonly isStandard: boolean;
  readonly definitionText: string;
}

/**
 * A definition the engine takes, or a refusal that names each fault under
 * `definition`. What a browser sends and what the database stores are both
 * read through here: neither is trusted.
 */
export function checkedDefinition(value: unknown): StoredReportDefinition {
  const checked = reportDesignCheckCheckStored.checkStoredDefinition(value);
  if (!checked.ok) {
    throw validationFailed(
      checked.problems.map(({ path, message }: DefinitionProblem) => ({
        path: path === '' ? 'definition' : `definition.${path}`,
        message,
      })),
    );
  }
  return checked.definition;
}

/** The stored text read back. A text the engine will not take is a fault. */
export function storedOfText(text: string): StoredReportDefinition {
  const checked = reportDesignCheckCheckStored.checkStoredDefinition(
    JSON.parse(text),
  );
  if (!checked.ok) {
    throw new Error('A stored report definition cannot be read.');
  }
  return checked.definition;
}

/** The text a definition is stored as: the engine's canonical JSON, so equal definitions have equal checksums. */
export const textOf = (definition: StoredReportDefinition): string =>
  reportTemplateCanonical.canonicalJsonOf(definition);

export const settingsOf = (
  definition: StoredReportDefinition,
): ReportTemplateDefinition =>
  definition.schemaVersion === 2
    ? reportDesignMigrateLayoutDefinition.layoutDefinitionOf(definition.data)
    : definition;

/** What stands between a draft and its publication, as the engine finds it. */
export function draftProblemsOf(
  template: Pick<ReportTemplateSummary, 'scope'>,
  definition: StoredReportDefinition,
  checkedAgainst: SurveyDefinition | null,
): readonly DefinitionProblem[] {
  if (definition.schemaVersion === 2) {
    return reportDesignCheckDesignCompleteness.designPublicationProblems(
      definition,
      template.scope,
      checkedAgainst,
    );
  }
  return [
    ...reportTemplateCompleteness.publicationProblems(
      definition,
      template.scope,
      checkedAgainst,
    ),
    ...reportTemplateBuilt.builtProblems(definition),
  ];
}

export function summaryOf(wire: WireTemplateSummary): ReportTemplateSummary {
  return {
    id: wire.id,
    name: wire.name,
    description: wire.description,
    scope: wire.scope,
    survey: wire.survey ?? null,
    isStandard: wire.isStandard,
    state: wire.state,
    latestVersionNumber: wire.latestVersionNumber,
    hasDraft: wire.hasDraft,
    boundCycleCount: wire.boundCycleCount,
    updatedAt: wire.updatedAt,
  };
}

const versionSummaryOf = (
  wire: WireVersionSummary,
): ReportTemplateVersionSummary => ({
  id: wire.id,
  versionNumber: wire.versionNumber,
  publishedAt: wire.publishedAt,
  publishedBy: wire.publishedBy,
  onOffer: wire.onOffer,
  contentChecksum: wire.contentChecksum,
});

export function detailOf(
  wire: WireTemplateDetail,
  checkedAgainst: SurveyDefinition | null,
): ReportTemplateDetail {
  const draft = wire.draft ? storedOfText(wire.draft.definitionText) : null;
  return {
    ...summaryOf(wire),
    draft:
      draft && wire.draft
        ? {
            definition: draft,
            copyrightLine: reportTemplateCopyrightLine.copyrightLineOf(
              settingsOf(draft),
              false,
            ),
            editCounter: wire.draft.editCounter,
            problems: draftProblemsOf(wire, draft, checkedAgainst),
          }
        : null,
    versions: wire.versions.map(versionSummaryOf),
    createdBy: wire.createdBy,
    createdAt: wire.createdAt as ReportTemplateDetail['createdAt'],
  };
}

export function versionDetailOf(
  wire: WireTemplateVersion,
): ReportTemplateVersionDetail {
  const definition = storedOfText(wire.definitionText);
  return {
    ...versionSummaryOf(wire),
    templateId: wire.templateId as ReportTemplateVersionDetail['templateId'],
    templateName: wire.templateName,
    definition,
    copyrightLine: reportTemplateCopyrightLine.copyrightLineOf(
      settingsOf(definition),
      wire.isStandard,
    ),
    checkedAgainstSurveyVersionId:
      wire.checkedSurveyVersionId as ReportTemplateVersionDetail['checkedAgainstSurveyVersionId'],
  };
}
