import {
  STANDARD_APPLIED_TEMPLATE,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  type AppliedTemplate,
  type ReportDesign,
  type ReportTemplateDefinition,
  type ReportTemplateVersionId,
  type StoredReportDefinition,
} from '@orbit360/contract';
import { checkStoredDefinition } from '../../report-design/check/check-stored';
import { STANDARD_REPORT_DESIGN } from '../../report-design/defaults/standard-design';
import { designOf } from '../../report-design/migrate/design-of';
import { layoutDefinitionOf } from '../../report-design/migrate/layout-definition';
import { copyrightLineOf } from '../../report-template/definition/copyright-line';
import { storedDefinition } from '../../report-template/definition/stored-definition';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../../report-template/standard-template';

/**
 * The template version a report is built with: what the
 * report says of it, and its definition, which `buildReport` applies.
 */
export interface BoundTemplate {
  readonly applied: AppliedTemplate;
  /**
   * The data settings, with the blocks the classic layout is built from: a
   * version 1 as it is stored; under a design, the design's data settings
   * with the standard's blocks.
   */
  readonly definition: ReportTemplateDefinition;
  /** The design the report's pages are resolved with: a design as stored, a version 1 read as one. */
  readonly design: ReportDesign;
  /** Whether the stored definition is a design, so that the comments sent are the design's. */
  readonly designed: boolean;
}

type TemplateIdentity = Pick<
  AppliedTemplate,
  'templateId' | 'templateVersionId' | 'name' | 'versionNumber' | 'isStandard'
>;

/** A stored definition of either schema version as the template a report is built with. */
export function boundTemplateFrom(
  stored: StoredReportDefinition,
  identity: TemplateIdentity,
): BoundTemplate {
  const designed = stored.schemaVersion === 2;
  const definition = designed ? layoutDefinitionOf(stored.data) : stored;
  return {
    applied: appliedOf(definition, identity),
    definition,
    design: designOf(stored),
    designed,
  };
}

/**
 * A stored definition as it is read, which is not trusted: it is checked
 * again by the one check of either schema version. One that does not pass
 * is never applied, in whole or in part: the report is built with the
 * standard template, minimums and all, and says in place of which version.
 */
export function boundTemplateRead(
  stored: unknown,
  identity: TemplateIdentity,
): BoundTemplate {
  const checked = checkStoredDefinition(stored);
  if (checked.ok) return boundTemplateFrom(checked.definition, identity);
  return {
    ...STANDARD_BOUND_TEMPLATE,
    applied: {
      ...STANDARD_APPLIED_TEMPLATE,
      inPlaceOf: {
        name: identity.name,
        versionNumber: identity.versionNumber,
      },
    },
  };
}

/** Version 1 of the standard template, held as code. */
export const STANDARD_BOUND_TEMPLATE: BoundTemplate = {
  applied: STANDARD_APPLIED_TEMPLATE,
  definition: STANDARD_REPORT_TEMPLATE_DEFINITION,
  design: STANDARD_REPORT_DESIGN,
  designed: false,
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
  identity: TemplateIdentity,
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
  return boundTemplateFrom(definition, {
    templateId: row.templateId as AppliedTemplate['templateId'],
    templateVersionId: row.id as ReportTemplateVersionId,
    name: row.template.name,
    versionNumber: row.versionNumber,
    isStandard: row.template.isStandard,
  });
}
