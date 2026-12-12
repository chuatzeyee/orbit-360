import {
  RBL_LIMITS,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  STARTING_DESIGNS,
  type CreateReportTemplateRequest,
  type DefinitionProblem,
  type IsoDateTime,
  type Page,
  type PublishReportTemplateRequest,
  type ReportPreview,
  type ReportPreviewRequest,
  type ReportTemplateDetail,
  type ReportTemplateId,
  type ReportTemplateSummary,
  type ReportTemplateVersionDetail,
  type ReportTemplateVersionId,
  type SaveReportTemplateDraftRequest,
  type StoredReportDefinition,
  structureWords,
} from '@orbit360/contract';
import {
  reportDesignCheckCheckStored,
  reportDesignDefaultsStartingDesigns,
  reportTemplateCanonical,
} from '@orbit360/engine';
import { Refusal, invalid, refuse, validationFailed } from '../../answers';
import { read, write, type WriteContext } from '../context';
import {
  aCount,
  aNameUpTo,
  anId,
  nullOr,
  oneOfThese,
  optionally,
  readBody,
  readNoBody,
  textUpTo,
} from '../logic/request-body';
import {
  PREVIEW_BODY,
  previewOnCycle,
  previewOnExample,
  previewSubjectOf,
} from '../logic/template-preview';
import {
  checkedAgainstOf,
  detailOf,
  draftProblemsOf,
  isReadOnly,
  summaryOf,
  templateNotFound,
  templateOf,
  versionDetailOf,
  versionsOf,
} from '../logic/template-reads';
import {
  PAGING,
  byName,
  byText,
  holds,
  pageOf,
  pageWindow,
  readQuery,
  searchText,
  trueOrFalse,
} from '../../query';
import type { ModuleRoutes } from '../registry';
import type { ReadState, ReportTemplateRow } from '../state';

/**
 * Report templates: the list, one template and its versions, a draft saved
 * whole from its edit token, publication as the next frozen version, and a
 * preview that keeps nothing. A definition is of either schema version:
 * version 1 as it has always been, or a design. The two templates the
 * product ships, the standard report and the reel, are read and copied,
 * never changed. Every rule of a definition is the engine's.
 */

const iso = (moment: Date): IsoDateTime => moment.toISOString() as IsoDateTime;

/** A definition of either schema version that its schema accepts, or every fault named under `definition`. */
function checkedDefinition(value: unknown): StoredReportDefinition {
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

/** Refuses a name another template has, without regard to letter case or surrounding spaces. */
function requireNameFree(state: ReadState, name: string, ownId?: string): void {
  const wanted = name.trim().toLocaleLowerCase();
  const taken = state.reportTemplates.some(
    (each) =>
      each.id !== ownId && each.name.trim().toLocaleLowerCase() === wanted,
  );
  if (taken) {
    throw refuse(
      'REPORT_TEMPLATE_NAME_TAKEN',
      'Another report template has this name.',
    );
  }
}

// The platform's own code, with no details: naming a field would say nothing more.
const readOnly = (): Refusal =>
  refuse(
    'REPORT_TEMPLATE_READ_ONLY',
    'This report cannot be changed. Make a copy to change it.',
  );

/**
 * What a new template's draft begins as: one of the starting designs, a
 * copy of the version named, or a copy of the standard report where neither
 * is asked for. A template begun from what the product ships has no
 * copyright line, and says so.
 */
function firstDraft(
  state: ReadState,
  request: CreateReportTemplateRequest,
): { readonly draft: StoredReportDefinition; readonly from: string } {
  const start = request.startFrom ?? null;
  if (start !== null) {
    if (request.copyFromVersionId !== null) {
      throw invalid(
        'startFrom',
        'Choose a starting design or a version to copy, not both.',
      );
    }
    const design = reportDesignDefaultsStartingDesigns.startingDesignOf(start);
    return {
      draft: { ...design, data: { ...design.data, copyrightLine: null } },
      from: start,
    };
  }
  const sourceId =
    request.copyFromVersionId ?? STANDARD_REPORT_TEMPLATE_VERSION_ID;
  const source = state.reportTemplateVersions.find(({ id }) => id === sourceId);
  if (!source) {
    throw templateNotFound();
  }
  const { definition } = source;
  const shipped = state.reportTemplates.some(
    (template) => template.id === source.templateId && isReadOnly(template),
  );
  if (!shipped) {
    return { draft: definition, from: source.id };
  }
  return {
    draft:
      definition.schemaVersion === 2
        ? { ...definition, data: { ...definition.data, copyrightLine: null } }
        : { ...definition, copyrightLine: null },
    from: source.id,
  };
}

const draftConflict = (hasDraft: boolean): Refusal =>
  new Refusal(
    'CONFLICT',
    hasDraft
      ? 'This template already has a draft.'
      : 'This template has no draft. Start a new draft first.',
  );

/**
 * The template whose draft a change is made to, from the edit token the
 * change names: refused, in this order, where there is no such template, it
 * is the standard, the token has moved on, or there is no draft.
 */
function claimedDraft(
  state: ReadState,
  templateId: string,
  editCounter: number,
): ReportTemplateRow & { readonly draft: StoredReportDefinition } {
  const template = templateOf(state, templateId);
  if (isReadOnly(template)) {
    throw readOnly();
  }
  if ((template.editCounter ?? 0) !== editCounter) {
    throw refuse(
      'REPORT_TEMPLATE_STALE',
      'Someone else changed this template since you opened it.',
    );
  }
  if (!template.draft) {
    throw draftConflict(false);
  }
  return template as ReportTemplateRow & {
    readonly draft: StoredReportDefinition;
  };
}

function put(context: WriteContext, template: ReportTemplateRow): void {
  context.state.reportTemplates = context.state.reportTemplates.some(
    ({ id }) => id === template.id,
  )
    ? context.state.reportTemplates.map((each) =>
        each.id === template.id ? template : each,
      )
    : [...context.state.reportTemplates, template];
}

export const reportTemplatesRoutes: ModuleRoutes = {
  // The standard first, then the reel, then by name; archived ones only when asked.
  'GET /report-templates': read(
    'HR_ADMIN',
    ({ state, query }): Page<ReportTemplateSummary> => {
      const asked = readQuery(query, {
        ...PAGING,
        search: searchText,
        includeArchived: trueOrFalse,
      });
      const rows = state.reportTemplates
        .filter(
          (template) =>
            holds(template.name, asked.search) &&
            (asked.includeArchived || !template.archivedAt),
        )
        .sort(
          (a, b) =>
            Number(b.isStandard) - Number(a.isStandard) ||
            Number(isReadOnly(b)) - Number(isReadOnly(a)) ||
            byName(a.name, b.name) ||
            byText(a.id, b.id),
        );
      const page = pageOf(rows, pageWindow(asked));
      return {
        ...page,
        items: page.items.map((template) => summaryOf(state, template)),
      };
    },
  ),

  'GET /report-templates/:templateId': read(
    'HR_ADMIN',
    ({ state, params }): ReportTemplateDetail =>
      detailOf(state, templateOf(state, params['templateId'])),
  ),

  'GET /report-templates/:templateId/versions/:versionId': read(
    'HR_ADMIN',
    ({ state, params }): ReportTemplateVersionDetail => {
      const template = templateOf(state, params['templateId']);
      const version = versionsOf(state, template.id).find(
        ({ id }) => id === params['versionId'],
      );
      if (!version) {
        throw templateNotFound();
      }
      return versionDetailOf(state, template, version);
    },
  ),

  // A template for one questionnaire or for any, its draft a starting
  // design, a copy of the version named, or a copy of the standard's.
  // A template for any questionnaire must be a design, since version 1 has
  // no such template but the standard.
  'POST /report-templates': write(
    'HR_ADMIN',
    (context): ReportTemplateDetail => {
      const { state, now, me } = context;
      const request = readBody<CreateReportTemplateRequest>(context.body, {
        name: aNameUpTo(RBL_LIMITS.nameLength),
        description: nullOr(textUpTo(RBL_LIMITS.descriptionLength)),
        surveyId: nullOr(anId),
        copyFromVersionId: nullOr(anId),
        startFrom: optionally(oneOfThese(STARTING_DESIGNS)),
      });
      const name = request.name.trim();
      const survey =
        request.surveyId === null
          ? null
          : state.surveys.find(({ id }) => id === request.surveyId);
      if (survey === undefined) {
        throw invalid('surveyId', 'No survey has this identifier.');
      }
      const { draft, from } = firstDraft(state, request);
      if (survey === null && draft.schemaVersion !== 2) {
        throw invalid(
          'surveyId',
          'Choose a survey, or start from a design to make a report for any survey.',
        );
      }
      requireNameFree(state, name);
      const template: ReportTemplateRow = {
        id: context.newId<ReportTemplateId>(),
        name,
        isStandard: false,
        description: request.description?.trim() || null,
        scopeSurveyId: survey?.id ?? null,
        draft,
        editCounter: 0,
        archivedAt: null,
        createdById: me.id,
        createdAt: iso(now),
        updatedAt: iso(now),
      };
      put(context, template);
      context.audit({
        action: 'REPORT_TEMPLATE_CREATED',
        entityType: 'REPORT_TEMPLATE',
        entityId: template.id,
        entityLabel: name,
        facts: {
          scope: survey === null ? 'GENERAL' : 'SURVEY',
          ...(survey === null ? {} : { surveyId: survey.id }),
          ...(request.startFrom
            ? { startedFrom: from }
            : { copiedFromVersionId: from }),
        },
      });
      return detailOf(context.state, template);
    },
  ),

  // The whole draft replaced, with the name and description. A save writes
  // no audit entry.
  'PUT /report-templates/:templateId/draft': write(
    'HR_ADMIN',
    (context): ReportTemplateDetail => {
      const { state, params, now } = context;
      const request = readBody<SaveReportTemplateDraftRequest>(context.body, {
        editCounter: aCount,
        name: aNameUpTo(RBL_LIMITS.nameLength),
        description: nullOr(textUpTo(RBL_LIMITS.descriptionLength)),
        definition: () => undefined,
      });
      const definition = checkedDefinition(request.definition);
      const template = claimedDraft(
        state,
        params['templateId'],
        request.editCounter,
      );
      if (!template.scopeSurveyId && definition.schemaVersion !== 2) {
        throw invalid(
          'definition.schemaVersion',
          'A report for any survey must be a design.',
        );
      }
      const name = request.name.trim();
      requireNameFree(state, name, template.id);
      const saved: ReportTemplateRow = {
        ...template,
        name,
        description: request.description?.trim() || null,
        draft: definition,
        editCounter: request.editCounter + 1,
        updatedAt: iso(now),
      };
      put(context, saved);
      return detailOf(context.state, saved);
    },
  ),

  // A new draft of a published template, a copy of its latest version.
  'POST /report-templates/:templateId/draft': write(
    'HR_ADMIN',
    (context): ReportTemplateDetail => {
      const { state, params, now } = context;
      readNoBody(context.body);
      const template = templateOf(state, params['templateId']);
      if (isReadOnly(template)) {
        throw readOnly();
      }
      const latest = versionsOf(state, template.id)[0];
      if (template.draft || !latest) {
        throw draftConflict(!!template.draft);
      }
      const started: ReportTemplateRow = {
        ...template,
        draft: latest.definition,
        editCounter: (template.editCounter ?? 0) + 1,
        updatedAt: iso(now),
      };
      put(context, started);
      return detailOf(context.state, started);
    },
  ),

  // The draft, as it stood at the edit token, frozen as the next version
  // with the questionnaire version it was checked against; the draft removed.
  'POST /report-templates/:templateId/publish': write(
    'HR_ADMIN',
    (context): ReportTemplateVersionDetail => {
      const { state, params, now, me } = context;
      const request = readBody<PublishReportTemplateRequest>(context.body, {
        editCounter: aCount,
      });
      const template = claimedDraft(
        state,
        params['templateId'],
        request.editCounter,
      );
      const problems = draftProblemsOf(state, template, template.draft);
      if (problems.length > 0) {
        throw refuse(
          'REPORT_TEMPLATE_INCOMPLETE',
          'The draft cannot be published yet.',
          { problems },
        );
      }
      const checkedAgainst = checkedAgainstOf(state, template);
      const version = {
        id: context.newId<ReportTemplateVersionId>(),
        templateId: template.id,
        versionNumber:
          (versionsOf(state, template.id)[0]?.versionNumber ?? 0) + 1,
        definition: template.draft,
        publishedAt: iso(now),
        publishedById: me.id,
        withdrawnAt: null,
        scopeSurveyVersionId: checkedAgainst?.id ?? null,
      };
      const published: ReportTemplateRow = {
        ...template,
        draft: null,
        editCounter: request.editCounter + 1,
        updatedAt: iso(now),
      };
      put(context, published);
      context.state.reportTemplateVersions = [
        ...context.state.reportTemplateVersions,
        version,
      ];
      context.audit({
        action: 'REPORT_TEMPLATE_PUBLISHED',
        entityType: 'REPORT_TEMPLATE',
        entityId: template.id,
        entityLabel: template.name,
        facts: {
          versionId: version.id,
          versionNumber: version.versionNumber,
          checksum: reportTemplateCanonical.checksumOfJson(version.definition),
          ...(checkedAgainst
            ? { checkedAgainstSurveyVersionId: checkedAgainst.id }
            : {}),
        },
      });
      return versionDetailOf(context.state, published, version);
    },
  ),

  // A definition shown as a report. On example data it writes nothing;
  // against a cycle it writes one audit entry, once the report is built.
  'POST /report-templates/preview': write(
    'HR_ADMIN',
    (context): ReportPreview => {
      const { state, me } = context;
      const request = readBody<ReportPreviewRequest>(
        context.body,
        PREVIEW_BODY,
      );
      const definition = checkedDefinition(request.definition);
      const subject = previewSubjectOf(state, request, definition);
      const { source } = request;
      if (source.kind === 'EXAMPLE') {
        return previewOnExample(
          definition,
          subject,
          source.example,
          structureWords(state.structure).nameLevel?.singular ?? null,
        );
      }
      const preview = previewOnCycle(
        state,
        me,
        definition,
        subject,
        source.cycleId,
        source.rateeId,
      );
      context.audit({
        action: 'REPORT_PREVIEWED',
        entityType: 'CYCLE',
        entityId: source.cycleId,
        entityLabel: preview.report.cycle.name,
        facts: {
          rateeId: source.rateeId,
          ...(subject.templateId === null
            ? {}
            : { templateId: subject.templateId }),
          templateVersion: subject.version,
        },
      });
      return preview;
    },
  ),
};
