import {
  REPORT_EXAMPLES,
  type AppliedTemplate,
  type DefinitionProblem,
  type RaterGroupType,
  type ReportPreview,
  type ReportPreviewRequest,
  type ReportTemplateId,
  type ReportTemplateScope,
  type ReportTemplateVersionId,
  type StoredReportDefinition,
  type SurveyDefinition,
} from '@orbit360/contract';
import {
  reportDesignCheckDesignCompleteness,
  reportDesignCheckDesignFit,
  reportTemplateBuilt,
  reportTemplateCanonical,
  reportTemplateCompleteness,
  reportTemplateFit,
  reportTemplateProblems,
  reportingBoundTemplate,
  reportingExampleReport,
} from '@orbit360/engine';
import { invalid, refuse } from '../../answers';
import type { ReadState, UserRow } from '../state';
import {
  buildReportOf,
  decideReportAccess,
  refusalOf,
  reportSubjectOf,
} from './report-read';
import {
  anId,
  anObjectOf,
  nullOr,
  oneOfThese,
  type Check,
} from './request-body';
import {
  scopeOf,
  settingsOf,
  templateNotFound,
  templateOf,
  versionsOf,
} from './template-reads';

/**
 * A definition shown as a report, never kept: checked for completeness and
 * for fit to its source, then built by the engine's one report builder. On
 * example data nothing of anyone's is read. Against a cycle it is held to
 * the same decision as an administrator's reading of the report, and reads
 * the stored results only.
 */

/** What the audit entry of a preview records in place of a version, for a draft. */
export const DRAFT = 'DRAFT';

// The identifiers a report built from a draft carries, which no stored
// version has: written by hand, beside the standard's own.
const UNSAVED_TEMPLATE_ID =
  '01400000-0000-4000-8000-0000000000f1' as ReportTemplateId;
const DRAFT_VERSION_ID =
  '01400000-0000-4000-8000-0000000000f2' as ReportTemplateVersionId;

/** What a preview is of: a published version, the draft of a template, or a definition not saved. */
export interface PreviewSubject {
  readonly template: reportingBoundTemplate.BoundTemplate;
  readonly scope: ReportTemplateScope;
  readonly scopeSurveyId: string | null;
  readonly checkedAgainstSurveyVersionId: string | null;
  /** For the audit entry: the template, `null` for a definition not saved. */
  readonly templateId: string | null;
  /** For the audit entry: the version, or `DRAFT`. */
  readonly version: string;
}

type Identity = Pick<
  AppliedTemplate,
  'templateId' | 'templateVersionId' | 'name' | 'versionNumber'
>;

const boundOf = (
  definition: StoredReportDefinition,
  identity: Identity,
  isStandard = false,
): reportingBoundTemplate.BoundTemplate =>
  reportingBoundTemplate.boundTemplateFrom(definition, {
    ...identity,
    isStandard,
  });

/** The subject of a preview; refused where the template or version named does not exist. */
export function previewSubjectOf(
  state: ReadState,
  request: ReportPreviewRequest,
  definition: StoredReportDefinition,
): PreviewSubject {
  if (request.templateVersionId !== null) {
    const version = state.reportTemplateVersions.find(
      ({ id }) => id === request.templateVersionId,
    );
    if (
      !version ||
      (request.templateId !== null && request.templateId !== version.templateId)
    ) {
      throw templateNotFound();
    }
    // What is previewed must be what the audit entry names.
    if (
      reportTemplateCanonical.checksumOfJson(definition) !==
      reportTemplateCanonical.checksumOfJson(version.definition)
    ) {
      throw invalid(
        'definition',
        'This is not the definition of the version named.',
      );
    }
    const template = templateOf(state, version.templateId);
    return {
      template: boundOf(
        definition,
        {
          templateId: template.id,
          templateVersionId: version.id,
          name: template.name,
          versionNumber: version.versionNumber,
        },
        template.isStandard,
      ),
      scope: scopeOf(template),
      scopeSurveyId: template.scopeSurveyId ?? null,
      checkedAgainstSurveyVersionId: version.scopeSurveyVersionId ?? null,
      templateId: template.id,
      version: version.id,
    };
  }
  if (request.templateId !== null) {
    const template = templateOf(state, request.templateId);
    return {
      // The number the draft would be published as.
      template: boundOf(definition, {
        templateId: template.id,
        templateVersionId: DRAFT_VERSION_ID,
        name: template.name,
        versionNumber:
          (versionsOf(state, template.id)[0]?.versionNumber ?? 0) + 1,
      }),
      scope: scopeOf(template),
      scopeSurveyId: template.scopeSurveyId ?? null,
      checkedAgainstSurveyVersionId: null,
      templateId: template.id,
      version: DRAFT,
    };
  }
  // A definition not saved yet is checked as a template for one survey, against the source's.
  return {
    template: boundOf(definition, {
      templateId: UNSAVED_TEMPLATE_ID,
      templateVersionId: DRAFT_VERSION_ID,
      name: 'Unsaved template',
      versionNumber: 1,
    }),
    scope: 'SURVEY',
    scopeSurveyId: null,
    checkedAgainstSurveyVersionId: null,
    templateId: null,
    version: DRAFT,
  };
}

/** The survey version and groups a preview is built on. */
interface PreviewTarget {
  readonly survey: SurveyDefinition;
  /** The survey the version is of; `null` for example data. */
  readonly surveyId: string | null;
  readonly checkedAgainst: SurveyDefinition | null;
  readonly groupsInUse: readonly RaterGroupType[];
}

/** The problems of a design's data settings, at their place in the design. */
const underData = (
  problems: readonly DefinitionProblem[],
): readonly DefinitionProblem[] =>
  problems.map(({ path, message }) => ({
    path: path === '' ? 'data' : `data.${path}`,
    message,
  }));

function previewProblems(
  definition: StoredReportDefinition,
  subject: PreviewSubject,
  target: PreviewTarget,
): readonly DefinitionProblem[] {
  const otherSurvey =
    subject.scopeSurveyId !== null &&
    target.surveyId !== null &&
    subject.scopeSurveyId !== target.surveyId;
  if (otherSurvey) {
    return [
      reportTemplateProblems.problem(
        '',
        'This template is for another survey than the cycle’s.',
      ),
    ];
  }
  const fitTo = {
    survey: target.survey,
    checkedAgainst: target.checkedAgainst,
    groupsInUse: target.groupsInUse,
  };
  if (definition.schemaVersion === 2) {
    const settings = settingsOf(definition);
    return [
      ...reportDesignCheckDesignCompleteness.designCompleteness(
        definition,
        subject.scope,
      ),
      ...underData(
        reportTemplateCompleteness.completenessProblems(
          settings,
          subject.scope,
        ),
      ),
      ...reportDesignCheckDesignFit.designFitProblems(definition, fitTo),
      ...underData(reportTemplateBuilt.builtProblems(settings)),
    ];
  }
  return [
    ...reportTemplateCompleteness.completenessProblems(
      definition,
      subject.scope,
    ),
    ...reportTemplateFit.fitProblems(definition, fitTo),
    ...reportTemplateBuilt.builtProblems(definition),
  ];
}

function refuseUnlessPreviewable(problems: readonly DefinitionProblem[]): void {
  if (problems.length > 0) {
    throw refuse(
      'REPORT_TEMPLATE_DOES_NOT_FIT',
      'This template cannot be shown with this data.',
      { problems },
    );
  }
}

/** A preview on one of the engine's examples: nothing of the demonstration's records is read. */
export function previewOnExample(
  definition: StoredReportDefinition,
  subject: PreviewSubject,
  example: (typeof REPORT_EXAMPLES)[number],
  /** The organisation's own word for the level it writes beside a name; `null` where it writes none. */
  unitLevel: string | null = null,
): ReportPreview {
  const { survey, raterGroups } =
    reportingExampleReport.exampleSurveyOf(example);
  refuseUnlessPreviewable(
    previewProblems(definition, subject, {
      survey,
      surveyId: null,
      checkedAgainst: null,
      groupsInUse: raterGroups,
    }),
  );
  return {
    source: 'EXAMPLE',
    isExampleData: true,
    report: reportingExampleReport.exampleReport(
      example,
      subject.template,
      unitLevel,
    ),
  };
}

/** A preview on a cycle's stored results, held to the decision an administrator's reading is held to. */
export function previewOnCycle(
  state: ReadState,
  reader: UserRow,
  definition: StoredReportDefinition,
  subject: PreviewSubject,
  cycleId: string,
  rateeId: string,
): ReportPreview {
  const found = reportSubjectOf(state, cycleId, rateeId);
  const decision = decideReportAccess(reader, found);
  if (decision !== 'GIVEN' || found === null) {
    throw refusalOf(
      decision as Exclude<typeof decision, 'GIVEN'>,
      found?.cycle ?? state.cycles.find(({ id }) => id === cycleId) ?? null,
    );
  }
  const versionOf = (id: string | null) =>
    state.surveyVersions.find((each) => each.id === id);
  const version = versionOf(found.cycle.surveyVersionId);
  if (!version) {
    throw new Error('A cycle is bound to a questionnaire version not kept.');
  }
  const checked = subject.checkedAgainstSurveyVersionId;
  const checkedAgainst =
    checked === null || checked === version.id ? null : versionOf(checked);
  refuseUnlessPreviewable(
    previewProblems(definition, subject, {
      survey: version.definition,
      surveyId: version.surveyId,
      checkedAgainst: checkedAgainst?.definition ?? null,
      groupsInUse: found.cycle.raterGroups.map(({ groupType }) => groupType),
    }),
  );
  return {
    source: 'CYCLE',
    isExampleData: false,
    report: buildReportOf(state, found, subject.template),
  };
}

/** The source of a preview: exactly one of the contract's two shapes. */
export const aPreviewSource: Check = (value, path, faults) => {
  const kind = (value as { kind?: unknown } | null)?.kind;
  if (kind === 'CYCLE') {
    anObjectOf({ kind: oneOfThese(['CYCLE']), cycleId: anId, rateeId: anId })(
      value,
      path,
      faults,
    );
  } else {
    anObjectOf({
      kind: oneOfThese(['EXAMPLE', 'CYCLE']),
      example: oneOfThese(REPORT_EXAMPLES),
    })(value, path, faults);
  }
};

/** The fields of a preview's body, the definition left to the schema. */
export const PREVIEW_BODY = {
  definition: (() => undefined) as Check,
  templateId: nullOr(anId),
  templateVersionId: nullOr(anId),
  source: aPreviewSource,
} as const;
