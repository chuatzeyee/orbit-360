import {
  REEL_REPORT_TEMPLATE_ID,
  type DefinitionProblem,
  type PersonRef,
  type ReportTemplateDefinition,
  type ReportTemplateDetail,
  type ReportTemplateDraft,
  type ReportTemplateScope,
  type ReportTemplateSummary,
  type ReportTemplateVersionDetail,
  type ReportTemplateVersionSummary,
  type StoredReportDefinition,
} from '@orbit360/contract';
import {
  reportDesignCheckDesignCompleteness,
  reportDesignMigrateLayoutDefinition,
  reportTemplateBuilt,
  reportTemplateCanonical,
  reportTemplateCompleteness,
  reportTemplateCopyrightLine,
} from '@orbit360/engine';
import { refuse, type Refusal } from '../../answers';
import type {
  ReadState,
  ReportTemplateRow,
  ReportTemplateVersionRow,
  SurveyVersionRow,
} from '../state';
import { personRefOf, userOf } from './people';
import { latestVersionOf, titleOf } from './survey-reads';

/**
 * Report templates as an administrator reads them: the joins a database
 * would make, and the contract's shapes. What stands between a draft and
 * publication is worked out by the engine each time a draft is read.
 */

export const templateNotFound = (): Refusal =>
  refuse('REPORT_TEMPLATE_NOT_FOUND', 'This report template does not exist.');

/** The template with the identifier, or the refusal for none. */
export function templateOf(state: ReadState, id: string): ReportTemplateRow {
  const template = state.reportTemplates.find((each) => each.id === id);
  if (!template) {
    throw templateNotFound();
  }
  return template;
}

/** A template's versions, the newest first. */
export function versionsOf(
  state: ReadState,
  templateId: string,
): ReportTemplateVersionRow[] {
  return state.reportTemplateVersions
    .filter((version) => version.templateId === templateId)
    .sort((a, b) => b.versionNumber - a.versionNumber);
}

export const scopeOf = (template: ReportTemplateRow): ReportTemplateScope =>
  template.scopeSurveyId ? 'SURVEY' : 'GENERAL';

/** The latest published version of the questionnaire a template is for; `null` for a general one, or where there is none. */
export function checkedAgainstOf(
  state: ReadState,
  template: ReportTemplateRow,
): SurveyVersionRow | null {
  return template.scopeSurveyId
    ? latestVersionOf(state, template.scopeSurveyId)
    : null;
}

/**
 * The data settings of a stored definition as version 1 reads them: a
 * version 1 as it is, a design's with the standard's blocks. What reads a
 * copyright line, a fit or a changed question reads it from here.
 */
export const settingsOf = (
  definition: StoredReportDefinition,
): ReportTemplateDefinition =>
  definition.schemaVersion === 2
    ? reportDesignMigrateLayoutDefinition.layoutDefinitionOf(definition.data)
    : definition;

/** Whether a template is one of the two the product ships, which are read and copied and never changed. */
export const isReadOnly = (template: ReportTemplateRow): boolean =>
  template.isStandard || template.id === REEL_REPORT_TEMPLATE_ID;

/** Every problem between a definition and publication: the rule's own, fit to the latest version, and what reports do not apply yet. */
export function draftProblemsOf(
  state: ReadState,
  template: ReportTemplateRow,
  definition: StoredReportDefinition,
): readonly DefinitionProblem[] {
  if (definition.schemaVersion === 2) {
    return reportDesignCheckDesignCompleteness.designPublicationProblems(
      definition,
      scopeOf(template),
      checkedAgainstOf(state, template)?.definition ?? null,
    );
  }
  return [
    ...reportTemplateCompleteness.publicationProblems(
      definition,
      scopeOf(template),
      checkedAgainstOf(state, template)?.definition ?? null,
    ),
    ...reportTemplateBuilt.builtProblems(definition),
  ];
}

const personOf = (
  state: ReadState,
  id: string | null | undefined,
): PersonRef | null => {
  const person = userOf(state, id ?? null);
  return person ? personRefOf(person) : null;
};

/** One row of the list. */
export function summaryOf(
  state: ReadState,
  template: ReportTemplateRow,
): ReportTemplateSummary {
  const versions = versionsOf(state, template.id);
  const versionIds = new Set<string>(versions.map(({ id }) => id));
  const survey = state.surveys.find(({ id }) => id === template.scopeSurveyId);
  return {
    id: template.id,
    name: template.name,
    description: template.description ?? null,
    scope: scopeOf(template),
    survey: survey ? { id: survey.id, title: titleOf(state, survey) } : null,
    isStandard: template.isStandard,
    state: template.archivedAt
      ? 'ARCHIVED'
      : versions.length > 0
        ? 'PUBLISHED'
        : 'NEVER_PUBLISHED',
    latestVersionNumber: versions[0]?.versionNumber ?? null,
    hasDraft: !!template.draft,
    boundCycleCount: state.cycles.filter((cycle) =>
      versionIds.has(cycle.reportTemplateVersionId),
    ).length,
    updatedAt: template.updatedAt ?? template.createdAt,
  };
}

function versionSummaryOf(
  state: ReadState,
  template: ReportTemplateRow,
  version: ReportTemplateVersionRow,
): ReportTemplateVersionSummary {
  return {
    id: version.id,
    versionNumber: version.versionNumber,
    publishedAt: version.publishedAt,
    publishedBy: personOf(state, version.publishedById),
    onOffer: !version.withdrawnAt && !template.archivedAt,
    contentChecksum: reportTemplateCanonical.checksumOfJson(version.definition),
  };
}

function draftOf(
  state: ReadState,
  template: ReportTemplateRow,
  definition: StoredReportDefinition,
): ReportTemplateDraft {
  return {
    definition,
    // A draft is never the standard's: it has none.
    copyrightLine: reportTemplateCopyrightLine.copyrightLineOf(
      settingsOf(definition),
      false,
    ),
    editCounter: template.editCounter ?? 0,
    problems: draftProblemsOf(state, template, definition),
  };
}

/** A template as the editor reads it. */
export function detailOf(
  state: ReadState,
  template: ReportTemplateRow,
): ReportTemplateDetail {
  return {
    ...summaryOf(state, template),
    draft: template.draft ? draftOf(state, template, template.draft) : null,
    versions: versionsOf(state, template.id).map((version) =>
      versionSummaryOf(state, template, version),
    ),
    createdBy: personOf(state, template.createdById),
    createdAt: template.createdAt,
  };
}

/** One version of one template, read-only. */
export function versionDetailOf(
  state: ReadState,
  template: ReportTemplateRow,
  version: ReportTemplateVersionRow,
): ReportTemplateVersionDetail {
  return {
    ...versionSummaryOf(state, template, version),
    templateId: template.id,
    templateName: template.name,
    definition: version.definition,
    copyrightLine: reportTemplateCopyrightLine.copyrightLineOf(
      settingsOf(version.definition),
      template.isStandard,
    ),
    checkedAgainstSurveyVersionId: version.scopeSurveyVersionId ?? null,
  };
}
