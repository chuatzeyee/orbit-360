import {
  REPORT_EXAMPLES,
  STANDARD_REPORT_TEMPLATE_ID,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  type CreateReportTemplateRequest,
  type DefinitionProblem,
  type Page,
  type RaterGroupType,
  type ReportPreview,
  type ReportPreviewRequest,
  type ReportTemplateDetail,
  type ReportTemplateSummary,
  type ReportTemplateVersionDetail,
  type StoredReportDefinition,
  type SurveyDefinition,
  type SurveyDetail,
  structureWords,
  type OrgStructure,
} from '@orbit360/contract';
import {
  reportDesignCheckDesignCompleteness,
  reportDesignCheckDesignFit,
  reportDesignDefaultsStartingDesigns,
  reportTemplateBuilt,
  reportTemplateCompleteness,
  reportTemplateFit,
  reportingBoundTemplate,
  reportingExampleReport,
  sha256Hex,
} from '@orbit360/engine';
import { Refusal, invalid, refuse } from '../../answers';
import {
  PAGING,
  holds,
  pageOf,
  pageWindow,
  readQuery,
  searchText,
  trueOrFalse,
} from '../../query';
import {
  frameOf,
  reportOf,
  type WireReport,
  type WireReportFrame,
} from '../adapters/reports';
import { withEveryComment } from '../adapters/every-comment';
import { definitionOfText } from '../adapters/surveys';
import {
  checkedDefinition,
  detailOf,
  draftProblemsOf,
  settingsOf,
  storedOfText,
  summaryOf,
  textOf,
  versionDetailOf,
  type WireTemplateDetail,
  type WireTemplateSummary,
  type WireTemplateVersion,
} from '../adapters/report-templates';
import { fieldsOf, type Asked, type Built } from '../context';

const templateNotFound = (): Refusal =>
  refuse('REPORT_TEMPLATE_NOT_FOUND', 'This report template does not exist.');

const templateId = (asked: Asked) => ({
  template_id: asked.params['templateId'],
});

/**
 * The questionnaire a template for one questionnaire is checked against: its
 * latest published version, or none where it has none or the template is for
 * any questionnaire.
 */
async function checkedAgainst(
  asked: Asked,
  wire: WireTemplateSummary,
): Promise<{
  readonly id: string;
  readonly definition: SurveyDefinition;
} | null> {
  if (!wire.survey) {
    return null;
  }
  const survey = await asked.call<SurveyDetail>('survey', {
    survey_id: wire.survey.id,
  });
  if (!survey.latestVersion) {
    return null;
  }
  const version = await asked.call<{ readonly canonicalText: string }>(
    'survey_version',
    { version_id: survey.latestVersion.id },
  );
  return {
    id: survey.latestVersion.id,
    definition: definitionOfText(version.canonicalText),
  };
}

async function detailWith(
  asked: Asked,
  wire: WireTemplateDetail,
): Promise<ReportTemplateDetail> {
  const against = wire.draft ? await checkedAgainst(asked, wire) : null;
  return detailOf(wire, against?.definition ?? null);
}

/** The database orders the list (the standard, what Orbit ships, then by name); the search and the page are applied here. */
export const reportTemplates: Built = async (
  asked,
): Promise<Page<ReportTemplateSummary>> => {
  const wanted = readQuery(asked.query, {
    ...PAGING,
    search: searchText,
    includeArchived: trueOrFalse,
  });
  const all = await asked.call<{
    readonly items: readonly WireTemplateSummary[];
  }>('report_templates');
  return pageOf(
    all.items
      .filter(
        (each) =>
          holds(each.name, wanted.search) &&
          (wanted.includeArchived === true || each.state !== 'ARCHIVED'),
      )
      .map(summaryOf),
    pageWindow(wanted),
  );
};

export const reportTemplate: Built = async (asked) =>
  detailWith(asked, await asked.call('report_template', templateId(asked)));

async function readVersion(
  asked: Asked,
  template: string,
  version: string,
): Promise<ReportTemplateVersionDetail> {
  return versionDetailOf(
    await asked.call<WireTemplateVersion>('report_template_version', {
      template_id: template,
      version_id: version,
    }),
  );
}

export const reportTemplateVersion: Built = (asked) =>
  readVersion(asked, asked.params['templateId'], asked.params['versionId']);

/** Without a copyright line of Orbit's own: a copy is the workspace's. */
const withoutCopyright = (
  definition: StoredReportDefinition,
): StoredReportDefinition =>
  definition.schemaVersion === 2
    ? { ...definition, data: { ...definition.data, copyrightLine: null } }
    : { ...definition, copyrightLine: null };

/**
 * The first draft of a new template: a starting design, or a copy of the
 * version named, or of the standard's. The database stores what it is sent;
 * what it is sent is decided here, as the in-browser backend of the test-only build decides it.
 */
async function firstDraft(
  asked: Asked,
  request: Partial<CreateReportTemplateRequest>,
): Promise<StoredReportDefinition> {
  const start = request.startFrom ?? null;
  const copied = request.copyFromVersionId ?? null;
  if (start !== null) {
    if (copied !== null) {
      throw invalid(
        'startFrom',
        'Choose a starting design or a version to copy, not both.',
      );
    }
    // A design to start from must be one that can be published as it is.
    return withoutCopyright(
      withEveryComment(
        reportDesignDefaultsStartingDesigns.startingDesignOf(start),
      ),
    );
  }
  const all = await asked.call<{
    readonly items: readonly WireTemplateSummary[];
  }>('report_templates');
  // The version is found among the templates read: the database reads a
  // version by its template, and a copy names the version only.
  const sourceId = copied ?? STANDARD_REPORT_TEMPLATE_VERSION_ID;
  for (const each of sourceId === STANDARD_REPORT_TEMPLATE_VERSION_ID
    ? [{ id: STANDARD_REPORT_TEMPLATE_ID, isReadOnly: true }]
    : all.items) {
    try {
      const version = await readVersion(asked, each.id, sourceId);
      return each.isReadOnly
        ? withoutCopyright(version.definition)
        : version.definition;
    } catch (thrown) {
      if (!(thrown instanceof Refusal) || thrown.status !== 404) {
        throw thrown;
      }
    }
  }
  throw templateNotFound();
}

export const createReportTemplate: Built = async (asked) => {
  const request = fieldsOf(asked.body) as Partial<CreateReportTemplateRequest>;
  const draft = await firstDraft(asked, request);
  return detailWith(
    asked,
    await asked.call('create_report_template', {
      body: JSON.stringify({
        name: request.name,
        description: request.description ?? null,
        surveyId: request.surveyId ?? null,
      }),
      definition: textOf(draft),
    }),
  );
};

export const saveReportTemplateDraft: Built = async (asked) => {
  const { editCounter, name, description, definition } = fieldsOf(asked.body);
  return detailWith(
    asked,
    await asked.call('save_report_template_draft', {
      ...templateId(asked),
      definition: textOf(checkedDefinition(definition)),
      edit_counter: editCounter,
      body: JSON.stringify({ name, description: description ?? null }),
    }),
  );
};

export const startReportTemplateDraft: Built = async (asked) =>
  detailWith(
    asked,
    await asked.call('start_report_template_draft', templateId(asked)),
  );

/**
 * Publishes the stored draft: read, checked by the engine against the
 * questionnaire it is for, and sent as exactly the text stored, so the
 * checksum the database answers with can be compared with the browser's own.
 */
export const publishReportTemplate: Built = async (asked) => {
  const wire = await asked.call<WireTemplateDetail>(
    'report_template',
    templateId(asked),
  );
  const editCounter = fieldsOf(asked.body)['editCounter'];
  if (!wire.draft) {
    // The database says who may not, what is read-only and what is stale.
    await asked.call('save_report_template_draft', {
      ...templateId(asked),
      definition: '{}',
      edit_counter: editCounter,
    });
    throw new Refusal(
      'CONFLICT',
      'This template has no draft. Start a new draft first.',
    );
  }
  const against = await checkedAgainst(asked, wire);
  const problems = draftProblemsOf(
    wire,
    storedOfText(wire.draft.definitionText),
    against?.definition ?? null,
  );
  if (problems.length > 0) {
    throw refuse(
      'REPORT_TEMPLATE_INCOMPLETE',
      'The draft cannot be published yet.',
      { problems },
    );
  }
  const published = await asked.call<{
    readonly id: string;
    readonly contentChecksum: string;
  }>('publish_report_template', {
    ...templateId(asked),
    definition: wire.draft.definitionText,
    edit_counter: editCounter,
    checked_survey_version_id: against?.id ?? null,
  });
  if (published.contentChecksum !== sha256Hex(wire.draft.definitionText)) {
    throw new Error(
      'The published version does not have the checksum of the text sent.',
    );
  }
  return readVersion(asked, wire.id, published.id);
};

// ─── The preview ─────────────────────────────────────────────────────────────

const UNSAVED_TEMPLATE_ID = '01400000-0000-4000-8000-0000000000f1';
const DRAFT_VERSION_ID = '01400000-0000-4000-8000-0000000000f2';

const underData = (
  problems: readonly DefinitionProblem[],
): readonly DefinitionProblem[] =>
  problems.map(({ path, message }) => ({
    path: path === '' ? 'data' : `data.${path}`,
    message,
  }));

function refuseUnlessPreviewable(
  definition: StoredReportDefinition,
  scope: 'GENERAL' | 'SURVEY',
  survey: SurveyDefinition,
  groupsInUse: readonly RaterGroupType[],
): void {
  const fitTo = { survey, checkedAgainst: null, groupsInUse };
  const settings = settingsOf(definition);
  const problems =
    definition.schemaVersion === 2
      ? [
          ...reportDesignCheckDesignCompleteness.designCompleteness(
            definition,
            scope,
          ),
          ...underData(
            reportTemplateCompleteness.completenessProblems(settings, scope),
          ),
          ...reportDesignCheckDesignFit.designFitProblems(definition, fitTo),
          ...underData(reportTemplateBuilt.builtProblems(settings)),
        ]
      : [
          ...reportTemplateCompleteness.completenessProblems(definition, scope),
          ...reportTemplateFit.fitProblems(definition, fitTo),
          ...reportTemplateBuilt.builtProblems(definition),
        ];
  if (problems.length > 0) {
    throw refuse(
      'REPORT_TEMPLATE_DOES_NOT_FIT',
      'This template cannot be shown with this data.',
      { problems },
    );
  }
}

/**
 * A report drawn with a definition that may not be stored yet. Nothing is
 * written: an example is the engine's own, and a run's is the report the
 * reader may already read, laid out with the definition sent.
 */
export const previewReportTemplate: Built = async (
  asked,
): Promise<ReportPreview> => {
  const request = fieldsOf(asked.body) as Partial<ReportPreviewRequest>;
  const definition = checkedDefinition(request.definition);
  const source = request.source;
  const stored = request.templateId
    ? await asked.call<WireTemplateDetail>('report_template', {
        template_id: request.templateId,
      })
    : null;
  const version = stored?.versions.find(
    ({ id }) => id === request.templateVersionId,
  );
  if (request.templateVersionId && !version) {
    throw templateNotFound();
  }
  const scope = stored?.scope ?? 'SURVEY';
  const template = reportingBoundTemplate.boundTemplateFrom(definition, {
    templateId: stored?.id ?? UNSAVED_TEMPLATE_ID,
    templateVersionId: version?.id ?? DRAFT_VERSION_ID,
    name: stored?.name ?? 'Unsaved template',
    versionNumber:
      version?.versionNumber ?? (stored?.latestVersionNumber ?? 0) + 1,
    isStandard: stored?.isStandard ?? false,
  } as Parameters<typeof reportingBoundTemplate.boundTemplateFrom>[1]);

  if (source?.kind === 'CYCLE') {
    const read = await asked.call<WireReportFrame & WireReport>(
      'report_cells',
      {
        cycle_id: source.cycleId,
        ratee_id: source.rateeId,
      },
    );
    const frame = frameOf(read);
    // ponytail: a template for another questionnaire than the run's is told
    // apart by the fit check only; the database refuses binding it anyway.
    refuseUnlessPreviewable(
      definition,
      scope,
      frame.definition,
      frame.settings.map(({ raterGroupType }) => raterGroupType),
    );
    return {
      source: 'CYCLE',
      isExampleData: false,
      report: reportOf(frame, read, template),
    };
  }
  const example = source?.kind === 'EXAMPLE' ? source.example : undefined;
  if (!example || !REPORT_EXAMPLES.includes(example)) {
    throw invalid('source.example', 'Choose one of the examples.');
  }
  const { survey, raterGroups } =
    reportingExampleReport.exampleSurveyOf(example);
  refuseUnlessPreviewable(definition, scope, survey, raterGroups);
  return {
    source: 'EXAMPLE',
    isExampleData: true,
    report: reportingExampleReport.exampleReport(
      example,
      template,
      // In the organisation's own word for the level it writes beside a name.
      structureWords(
        (await asked.call<{ structure?: OrgStructure }>('site_settings'))
          .structure,
      ).nameLevel?.singular ?? null,
    ),
  };
};
