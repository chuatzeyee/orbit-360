/** What the report template specs share: an administrator, a template made, changed and published. */
import {
  type ReportTemplateDefinition,
  type ReportTemplateDetail,
  type ReportTemplateVersionDetail,
  type StoredReportDefinition,
} from '@orbit360/contract';
import { reportTemplateStandardTemplate } from '@orbit360/engine';
import * as sample from '@orbit360/engine/sample';
import { harness, type Harness } from './harness';

export const STANDARD =
  reportTemplateStandardTemplate.STANDARD_REPORT_TEMPLATE_DEFINITION;
export const SURVEY = sample.SAMPLE_SURVEY_ID;
export const NOBODY = '99999999-0000-4000-8000-000000000001';
export const TEMPLATES = '/report-templates';
export const RETITLED = 'What people wrote';

export const admin = (): Harness => harness().as('priya');

/** A template of the questionnaire, its draft a copy of the standard. */
export function created(
  demo: Harness,
  name = 'Team report',
): ReportTemplateDetail {
  const answer = demo.post<ReportTemplateDetail>(TEMPLATES, {
    name,
    description: null,
    surveyId: SURVEY,
    copyFromVersionId: null,
  });
  if (answer.status !== 200) {
    throw new Error(`Not created: ${answer.error?.code}`);
  }
  return answer.data;
}

export const draftOf = (
  template: ReportTemplateDetail,
): ReportTemplateDefinition => {
  const definition = template.draft?.definition;
  if (!definition) {
    throw new Error('The template has no draft.');
  }
  if (definition.schemaVersion !== 1) {
    throw new Error('The draft is a design, not a version 1 definition.');
  }
  return definition;
};

/** A definition with another title over its comments: a change every report shows. */
export const reworded = (
  definition: ReportTemplateDefinition,
): ReportTemplateDefinition => ({
  ...definition,
  blocks: definition.blocks.map((block) =>
    block.kind === 'COMMENTS' ? { ...block, title: RETITLED } : block,
  ),
});

export const commentsTitleOf = (
  definition: StoredReportDefinition | undefined,
): string | undefined => {
  if (definition?.schemaVersion !== 1) return undefined;
  const block = definition.blocks.find(({ kind }) => kind === 'COMMENTS');
  return block && 'title' in block ? (block.title ?? undefined) : undefined;
};

/** A definition the schema accepts and publication does not: the account of anonymity is not last. */
export const incomplete = (
  definition: ReportTemplateDefinition,
): ReportTemplateDefinition => ({
  ...definition,
  blocks: definition.blocks.slice(0, -1),
});

export function published(
  demo: Harness,
  name = 'Team report',
): ReportTemplateVersionDetail {
  const template = created(demo, name);
  const saved = demo.put<ReportTemplateDetail>(
    `${TEMPLATES}/${template.id}/draft`,
    {
      editCounter: template.draft?.editCounter,
      name,
      description: null,
      definition: reworded(draftOf(template)),
    },
  ).data;
  const answer = demo.post<ReportTemplateVersionDetail>(
    `${TEMPLATES}/${template.id}/publish`,
    {
      editCounter: saved.draft?.editCounter,
    },
  );
  if (answer.status !== 200) {
    throw new Error(`Not published: ${answer.error?.code}`);
  }
  return answer.data;
}
