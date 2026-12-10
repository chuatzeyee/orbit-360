import type {
  ReportTemplateDetail,
  ReportTemplateSummary,
  ReportTemplateVersionSummary,
  SurveyId,
} from '@orbit360/contract';
import { BINDING } from './binding-words';

/**
 * The templates a cycle can be bound to: published, not
 * archived, and general or for the cycle's survey. The standard comes first, then the
 * rest by name. Whether a version fits the cycle's own survey version is the server's
 * to say when it is chosen.
 */
export function offeredTemplates(
  templates: readonly ReportTemplateSummary[],
  surveyId: SurveyId,
): readonly ReportTemplateSummary[] {
  return templates
    .filter(
      (t) =>
        t.latestVersionNumber !== null &&
        t.state !== 'ARCHIVED' &&
        (t.scope === 'GENERAL' || t.survey?.id === surveyId),
    )
    .slice()
    .sort(
      (a, b) =>
        Number(b.isStandard) - Number(a.isStandard) ||
        a.name.localeCompare(b.name, 'en-GB'),
    );
}

/** A template's versions on offer, newest first. */
export function offeredVersions(
  detail: ReportTemplateDetail,
): readonly ReportTemplateVersionSummary[] {
  return detail.versions
    .filter((v) => v.onOffer)
    .slice()
    .sort((a, b) => b.versionNumber - a.versionNumber);
}

/** "Version 2, published 1 Dec 2026". */
export function versionWords(version: ReportTemplateVersionSummary): string {
  return BINDING.versionOf(version.versionNumber, version.publishedAt);
}
