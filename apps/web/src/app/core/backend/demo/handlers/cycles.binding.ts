import {
  SURVEY_LIMITS,
  type ChangeCycleReportTemplateRequest,
  type CycleReportTemplateBinding,
  type DefinitionProblem,
} from '@orbit360/contract';
import {
  reportDesignCheckDesignFit,
  reportTemplateBuilt,
  reportTemplateFit,
} from '@orbit360/engine';
import { refuse } from '../../answers';
import { read, write } from '../context';
import type { ModuleRoutes } from '../registry';
import type {
  CycleRow,
  ReadState,
  ReportTemplateRow,
  ReportTemplateVersionRow,
} from '../state';
import { cycleOf } from '../logic/cycle-reads';
import { aListOf, anId, readBody } from '../logic/request-body';
import { settingsOf } from '../logic/template-reads';

/**
 * A cycle's report template: the version it is bound to, and changing it.
 * Changing a binding touches no result: the next reading of a report builds
 * from the stored results with the version then bound.
 */

interface Bound {
  readonly version: ReportTemplateVersionRow;
  readonly template: ReportTemplateRow;
}

function boundOf(state: ReadState, versionId: string): Bound | null {
  const version = state.reportTemplateVersions.find(
    ({ id }) => id === versionId,
  );
  const template = state.reportTemplates.find(
    ({ id }) => id === version?.templateId,
  );
  return version && template ? { version, template } : null;
}

function bindingOf(
  state: ReadState,
  cycle: CycleRow,
): CycleReportTemplateBinding {
  const bound = boundOf(state, cycle.reportTemplateVersionId);
  if (!bound) {
    throw new Error('A cycle is bound to a report template version not kept.');
  }
  return {
    cycleId: cycle.id,
    templateId: bound.template.id,
    templateName: bound.template.name,
    templateVersionId: bound.version.id,
    versionNumber: bound.version.versionNumber,
    isStandard: bound.template.isStandard,
    // A cycle released before the time was kept was first released when its release was last changed.
    frozenAt:
      cycle.reportTemplateFrozenAt ??
      (cycle.resultsReleased ? cycle.resultsReleaseChangedAt : null),
  };
}

/** Whether a field another part of the demonstration keeps on a row is set. */
const isSet = (value: unknown): boolean =>
  value !== undefined && value !== null;

const textOf = (value: unknown): string | null =>
  typeof value === 'string' ? value : null;

const doesNotFit = (problems: readonly DefinitionProblem[]) =>
  refuse(
    'REPORT_TEMPLATE_DOES_NOT_FIT',
    'This template does not fit the cycle’s survey version.',
    { problems },
  );

/**
 * The version asked for, once it is found on offer, for the cycle's
 * questionnaire, fitting its version and the groups the cycle uses, and
 * confirmed where it was checked against another version.
 */
function checkedTarget(
  state: ReadState,
  cycle: CycleRow,
  request: ChangeCycleReportTemplateRequest,
): Bound {
  const target = boundOf(state, request.templateVersionId);
  if (!target) {
    throw refuse(
      'REPORT_TEMPLATE_NOT_FOUND',
      'This report template does not exist.',
    );
  }
  if (
    isSet(target.version['withdrawnAt']) ||
    isSet(target.template['archivedAt'])
  ) {
    throw refuse(
      'REPORT_TEMPLATE_NOT_ON_OFFER',
      'This version has been withdrawn and cannot be chosen for a cycle.',
    );
  }
  const versionOf = (id: string | null) =>
    state.surveyVersions.find((each) => each.id === id);
  const survey = versionOf(cycle.surveyVersionId);
  if (!survey) {
    throw new Error('A cycle is bound to a questionnaire version not kept.');
  }
  const scopeSurveyId = textOf(target.template['scopeSurveyId']);
  if (scopeSurveyId !== null && scopeSurveyId !== survey.surveyId) {
    throw doesNotFit([
      {
        path: '',
        message: 'This template is for another survey than the cycle’s.',
      },
    ]);
  }
  const scopeVersionId = textOf(target.version['scopeSurveyVersionId']);
  const checkedAgainst =
    scopeVersionId === null || scopeVersionId === survey.id
      ? undefined
      : versionOf(scopeVersionId);
  const stored = target.version.definition;
  // The data settings as version 1 reads them: a design's, or the definition itself.
  const definition = settingsOf(stored);
  const fitTo = {
    survey: survey.definition,
    checkedAgainst: checkedAgainst?.definition ?? null,
    groupsInUse: cycle.raterGroups.map(({ groupType }) => groupType),
  };
  const problems = [
    // A design is also held to the sections and questions its pages name.
    ...(stored.schemaVersion === 2
      ? reportDesignCheckDesignFit.designFitProblems(stored, fitTo)
      : reportTemplateFit.fitProblems(definition, fitTo)),
    ...reportTemplateBuilt.builtProblems(definition),
  ];
  if (problems.length > 0) {
    throw doesNotFit(problems);
  }
  if (checkedAgainst) {
    const changed = reportTemplateFit.changedQuestions(
      definition,
      checkedAgainst.definition,
      survey.definition,
    );
    const confirmed = new Set<string>(request.confirmedChangedQuestions);
    if (changed.some(({ questionId }) => !confirmed.has(questionId))) {
      throw refuse(
        'REPORT_TEMPLATE_CONFIRMATION_NEEDED',
        'This template was checked against another version of the survey.',
        {
          checkedAgainstSurveyVersionId: checkedAgainst.id,
          cycleSurveyVersionId: survey.id,
          changedQuestions: changed,
        },
      );
    }
  }
  return target;
}

export const bindingRoutes: ModuleRoutes = {
  'GET /cycles/:cycleId/report-template': read(
    'HR_ADMIN',
    ({ state, params }): CycleReportTemplateBinding =>
      bindingOf(state, cycleOf(state, params['cycleId'])),
  ),

  // Binds the version asked for, where the binding is still the one the
  // administrator saw. Binding the version already bound changes nothing and
  // writes nothing.
  'PUT /cycles/:cycleId/report-template': write(
    'HR_ADMIN',
    (context): CycleReportTemplateBinding => {
      const { state, params } = context;
      const request = readBody<ChangeCycleReportTemplateRequest>(context.body, {
        templateVersionId: anId,
        expectedCurrentVersionId: anId,
        confirmedChangedQuestions: aListOf(anId, {
          max: SURVEY_LIMITS.maxQuestions,
        }),
      });
      const cycle = cycleOf(state, params['cycleId']);
      if (cycle.reportTemplateVersionId !== request.expectedCurrentVersionId) {
        throw refuse(
          'CYCLE_REPORT_TEMPLATE_STALE',
          'Someone else changed this cycle’s report template since you opened it.',
        );
      }
      const before = boundOf(state, cycle.reportTemplateVersionId);
      const target = checkedTarget(state, cycle, request);
      if (target.version.id === cycle.reportTemplateVersionId) {
        return bindingOf(state, cycle);
      }
      const bound = { ...cycle, reportTemplateVersionId: target.version.id };
      state.cycles = state.cycles.map((each) =>
        each.id === bound.id ? bound : each,
      );
      context.audit({
        action: 'CYCLE_REPORT_TEMPLATE_CHANGED',
        entityType: 'CYCLE',
        entityId: cycle.id,
        entityLabel: cycle.name,
        facts: {
          from: `${before?.template.name ?? ''} version ${before?.version.versionNumber ?? ''}`,
          to: `${target.template.name} version ${target.version.versionNumber}`,
        },
      });
      return bindingOf(state, bound);
    },
  ),
};
