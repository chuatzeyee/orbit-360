import {
  STANDARD_APPLIED_TEMPLATE,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  type AppliedTemplate,
  type ReportTemplateDefinition,
  type ReportTemplateVersionId,
} from '@orbit360/contract';
import { copyrightLineOf } from '../../report-template/definition/copyright-line';
import { storedDefinition } from '../../report-template/definition/stored-definition';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../../report-template/standard-template';

/**
 * The template version a report is built with: what the
 * report says of it, and its definition, which `buildReport` applies.
 */
export interface BoundTemplate {
  readonly applied: AppliedTemplate;
  readonly definition: ReportTemplateDefinition;
}

/** Version 1 of the standard template, held as code. */
export const STANDARD_BOUND_TEMPLATE: BoundTemplate = {
  applied: STANDARD_APPLIED_TEMPLATE,
  definition: STANDARD_REPORT_TEMPLATE_DEFINITION,
};

/**
 * Version 1 of the standard template by its identifier, held as code; any
 * other version is read from the table by `readBoundTemplate`.
 */
export function boundTemplateOf(
  versionId: ReportTemplateVersionId,
): BoundTemplate {
  if (versionId === STANDARD_REPORT_TEMPLATE_VERSION_ID) {
    return STANDARD_BOUND_TEMPLATE;
  }
  throw new RangeError(
    `The report template version ${versionId} cannot be read.`,
  );
}

/** The one table `readBoundTemplate` reads: a stored version, its template's name, by identifier. */
export interface TemplateVersionTable {
  readonly reportTemplateVersion: {
    findUnique(args: {
      where: { id: string };
      select: typeof VERSION_SELECT;
    }): Promise<StoredVersion | null>;
  };
}

const VERSION_SELECT = {
  id: true,
  templateId: true,
  versionNumber: true,
  definition: true,
  template: { select: { name: true, isStandard: true } },
} as const;

interface StoredVersion {
  readonly id: string;
  readonly templateId: string;
  readonly versionNumber: number;
  readonly definition: string;
  readonly template: { readonly name: string; readonly isStandard: boolean };
}

/** What a report says of the template it was built with, from its definition. */
export function appliedOf(
  definition: ReportTemplateDefinition,
  identity: Pick<
    AppliedTemplate,
    'templateId' | 'templateVersionId' | 'name' | 'versionNumber' | 'isStandard'
  >,
): AppliedTemplate {
  return {
    ...identity,
    display: definition.display,
    reversedQuestionIds: definition.scoring.reversedQuestionIds,
    notApplicable: definition.scoring.notApplicable,
    labels: definition.labels,
    copyrightLine: copyrightLineOf(definition, identity.isStandard),
  };
}

/**
 * The template version of a cycle's binding: the standard's
 * version 1 as code, any other the published version as stored, its
 * definition checked by the schema. A version that is not there is a fault,
 * never read as the standard.
 */
export async function readBoundTemplate(
  db: TemplateVersionTable,
  versionId: ReportTemplateVersionId,
): Promise<BoundTemplate> {
  if (versionId === STANDARD_REPORT_TEMPLATE_VERSION_ID) {
    return STANDARD_BOUND_TEMPLATE;
  }
  const row = await db.reportTemplateVersion.findUnique({
    where: { id: versionId },
    select: VERSION_SELECT,
  });
  if (row === null) {
    throw new RangeError(
      `The report template version ${versionId} cannot be read.`,
    );
  }
  const definition = storedDefinition(
    row.definition,
    `report template version ${row.id}`,
  );
  return {
    applied: appliedOf(definition, {
      templateId: row.templateId as AppliedTemplate['templateId'],
      templateVersionId: row.id as ReportTemplateVersionId,
      name: row.template.name,
      versionNumber: row.versionNumber,
      isStandard: row.template.isStandard,
    }),
    definition,
  };
}
