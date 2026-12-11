import {
  DEFAULT_SURVEY_DISPLAY_MODE,
  SURVEY_SORT_FIELDS,
  SURVEY_STATUSES,
  type IsoDateTime,
  type OfferedSurveyVersionSummary,
  type OptionId,
  type Page,
  type QuestionId,
  type SectionId,
  type SurveyDefinition,
  type SurveyDetail,
  type SurveyId,
  type SurveyListPage,
  type SurveyVersionDetail,
  type SurveyVersionId,
} from '@orbit360/contract';
import {
  surveyCanonical,
  surveyCompleteness,
  surveyDefinitionSchema,
  surveyDraftRules,
} from '@orbit360/engine';
import { notFound, refuse, validationFailed } from '../../answers';
import { read, write, type WriteContext } from '../context';
import { personRefOf, userOf } from '../logic/people';
import {
  readCreateSurvey,
  readSaveDraft,
  readTransition,
  validDraft,
} from '../logic/survey-draft-body';
import {
  countsOf,
  isOnOffer,
  latestVersionOf,
  offeredVersionOf,
  surveyDetailOf,
  surveyOf,
  surveySummaryOf,
  titleOf,
  versionDetailOf,
} from '../logic/survey-reads';
import {
  PAGING,
  byName,
  byText,
  holds,
  oneOf,
  orderOf,
  pageOf,
  pageWindow,
  readQuery,
  sortingBy,
  trueOrFalse,
} from '../../query';
import type { ModuleRoutes } from '../registry';
import type { ReadState, SurveyRow, SurveyVersionRow } from '../state';
import { rowOf, withRow } from '../store';

/**
 * Questionnaires: the list, a draft and its saves under the edit counter,
 * and publishing a draft as a frozen version with its checksum. What a draft
 * may hold, when it is complete and what its checksum is are the engine's.
 * Starting a new draft of a published questionnaire, withdrawing a version
 * and archiving have no page in this edition and no operation here.
 */

type Draft = surveyDraftRules.DraftContent;

const sameTitle = (a: string, b: string): boolean =>
  a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** No other questionnaire has the title, in any letter case. */
function checkTitleFree(state: ReadState, title: string, ownId?: string): void {
  const taken = state.surveys.some(
    (survey) => survey.id !== ownId && sameTitle(titleOf(state, survey), title),
  );
  if (taken) {
    throw refuse(
      'SURVEY_TITLE_TAKEN',
      'Another survey already has this title.',
    );
  }
}

/**
 * The questionnaire, claimed for one change: the edit counter stated must be
 * the one stored, and goes up by one. A copy that has since changed is
 * refused saying who changed it and how the questionnaire now stands.
 */
function claimed(
  context: WriteContext,
  surveyId: string,
  statedCounter: number,
): SurveyRow {
  const { state, me, now } = context;
  const survey = surveyOf(state, surveyId);
  if (survey.editCounter !== statedCounter) {
    const changedBy = userOf(state, survey.updatedById);
    if (!changedBy) {
      throw notFound();
    }
    throw refuse(
      'SURVEY_CHANGED',
      'The survey has been changed since it was loaded.',
      {
        changedBy: personRefOf(changedBy),
        changedAt: survey.updatedAt,
        status: survey.status,
        hasDraft: survey.draft !== null,
        latestVersionNumber:
          latestVersionOf(state, survey.id)?.versionNumber ?? null,
      },
    );
  }
  return {
    ...survey,
    editCounter: survey.editCounter + 1,
    updatedById: me.id,
    updatedAt: now.toISOString() as IsoDateTime,
  };
}

/** The identifiers the stored draft holds, and the spelling it keeps for each category. */
function storedIdentifiers(
  draft: SurveyDefinition,
): surveyDraftRules.StoredIdentifiers & { readonly categories: string[] } {
  const questions = draft.sections.flatMap((section) => section.questions);
  return {
    sectionIds: new Set(draft.sections.map(({ id }) => id)),
    questionIds: new Set(questions.map(({ id }) => id)),
    questionOfOption: new Map(
      questions.flatMap((question) =>
        question.type === 'MCQ'
          ? question.options.map(({ id }) => [id, question.id] as const)
          : [],
      ),
    ),
    categories: questions.map(({ category }) => category),
  };
}

/** The draft as a definition: every new section, question and option given its identifier. */
function definitionOfDraft(
  draft: Draft,
  newId: WriteContext['newId'],
): SurveyDefinition {
  return {
    title: draft.title,
    description: draft.description,
    displayMode: draft.displayMode,
    sections: draft.sections.map((section) => ({
      id: section.id ?? newId<SectionId>(),
      name: section.name,
      description: section.description,
      questions: section.questions.map((question) => {
        const id = question.id ?? newId<QuestionId>();
        return question.type === 'MCQ'
          ? {
              ...question,
              id,
              options: question.options.map((option) => ({
                id: option.id ?? newId<OptionId>(),
                text: option.text,
              })),
            }
          : { ...question, id };
      }),
    })),
  };
}

function listed(
  state: ReadState,
  query: ReadonlyMap<string, readonly string[]>,
): SurveyListPage {
  const asked = readQuery(query, {
    ...PAGING,
    ...sortingBy(SURVEY_SORT_FIELDS),
    status: oneOf(SURVEY_STATUSES),
    includeArchived: trueOrFalse,
  });
  const { sort, direction } = orderOf(asked, {
    sort: 'updatedAt',
    direction: 'desc',
  });
  const sign = direction === 'desc' ? -1 : 1;
  const matching = state.surveys
    .filter((survey) =>
      asked.status === undefined
        ? asked.includeArchived === true || survey.status !== 'ARCHIVED'
        : survey.status === asked.status,
    )
    .map((survey) => surveySummaryOf(state, survey))
    .filter((survey) => holds(survey.title, asked.search))
    .sort(
      (a, b) =>
        sign *
          (sort === 'title'
            ? byName(a.title, b.title)
            : byText(a.updatedAt, b.updatedAt)) || sign * byText(a.id, b.id),
    );
  const draftsAreListed =
    asked.status === undefined || asked.status === 'DRAFT';
  return {
    ...pageOf(matching, pageWindow(asked)),
    draftTotal: draftsAreListed
      ? matching.filter(({ status }) => status === 'DRAFT').length
      : 0,
  };
}

export const surveysRoutes: ModuleRoutes = {
  'GET /surveys': read('HR_ADMIN', ({ state, query }) => listed(state, query)),

  'POST /surveys': write('HR_ADMIN', (context): SurveyDetail => {
    const { state, me, now } = context;
    const request = readCreateSurvey(context.body);
    const draft = validDraft({
      title: request.title,
      description: request.description ?? null,
      displayMode: request.displayMode ?? DEFAULT_SURVEY_DISPLAY_MODE,
      sections: [],
    });
    checkTitleFree(state, draft.title);
    const at = now.toISOString() as IsoDateTime;
    const survey: SurveyRow = {
      id: context.newId<SurveyId>(),
      status: 'DRAFT',
      draft: definitionOfDraft(draft, context.newId),
      editCounter: 0,
      createdAt: at,
      createdById: me.id,
      updatedAt: at,
      updatedById: me.id,
    };
    state.surveys = withRow(state.surveys, survey);
    context.audit({
      action: 'SURVEY_CREATED',
      entityType: 'SURVEY',
      entityId: survey.id,
      entityLabel: draft.title,
    });
    return surveyDetailOf(state, survey);
  }),

  'GET /surveys/:surveyId': read('HR_ADMIN', ({ state, params }) =>
    surveyDetailOf(state, surveyOf(state, params['surveyId'])),
  ),

  // A save is not audited: the draft is whoever last saved it.
  'PUT /surveys/:surveyId/draft': write('HR_ADMIN', (context): SurveyDetail => {
    const { state, params } = context;
    const request = readSaveDraft(context.body);
    const draft = validDraft(request);
    const survey = claimed(context, params['surveyId'], request.editCounter);
    if (survey.draft === null || survey.status === 'ARCHIVED') {
      throw refuse('SURVEY_NO_DRAFT', 'This survey has no draft to edit.', {
        status: survey.status,
      });
    }
    const held = storedIdentifiers(survey.draft);
    const unknown = surveyDraftRules.unknownIdentifiers(draft, held);
    if (unknown.length > 0) {
      throw validationFailed(unknown);
    }
    checkTitleFree(state, draft.title, survey.id);
    const saved: SurveyRow = {
      ...survey,
      draft: definitionOfDraft(
        surveyDraftRules.withKeptCategories(draft, held.categories),
        context.newId,
      ),
    };
    state.surveys = withRow(state.surveys, saved);
    return surveyDetailOf(state, saved);
  }),

  'POST /surveys/:surveyId/publish': write(
    'HR_ADMIN',
    (context): SurveyVersionDetail => {
      const { state, params, me, now } = context;
      const request = readTransition(context.body);
      const survey = claimed(context, params['surveyId'], request.editCounter);
      const latest = latestVersionOf(state, survey.id);
      if (survey.draft === null || survey.status === 'ARCHIVED') {
        throw refuse(
          'SURVEY_TRANSITION_NOT_ALLOWED',
          "The survey's state does not allow this.",
          {
            status: survey.status,
            hasDraft: survey.draft !== null,
            latestVersionNumber: latest?.versionNumber ?? null,
            isVersionWithdrawn: null,
          },
        );
      }
      const notComplete = surveyCompleteness.completenessOf(survey.draft);
      if (notComplete !== null) {
        throw refuse(
          'SURVEY_NOT_COMPLETE',
          'The draft is not complete.',
          notComplete,
        );
      }
      const checksum = surveyCanonical.checksumOf(survey.draft);
      if (latest?.checksum === checksum) {
        throw refuse(
          'SURVEY_DRAFT_UNCHANGED',
          'Nothing has changed since the latest version.',
          { versionNumber: latest.versionNumber },
        );
      }
      const definition = surveyDefinitionSchema.parseDefinition(survey.draft);
      if (definition === null) {
        throw new Error('A draft does not have the shape of a definition.');
      }
      const version: SurveyVersionRow = {
        id: context.newId<SurveyVersionId>(),
        surveyId: survey.id,
        versionNumber: (latest?.versionNumber ?? 0) + 1,
        definition,
        checksum,
        publishedAt: now.toISOString() as IsoDateTime,
        publishedById: me.id,
        withdrawnAt: null,
      };
      state.surveyVersions = [...state.surveyVersions, version];
      state.surveys = withRow(state.surveys, {
        ...survey,
        status: 'PUBLISHED',
        draft: null,
      });
      context.audit({
        action: 'SURVEY_PUBLISHED',
        entityType: 'SURVEY',
        entityId: survey.id,
        entityLabel: definition.title,
        facts: {
          statusBefore: survey.status,
          versionNumber: version.versionNumber,
          checksum,
          ...countsOf(definition),
        },
      });
      return versionDetailOf(state, version);
    },
  ),

  'GET /survey-versions/on-offer': read(
    'HR_ADMIN',
    ({ state, query }): Page<OfferedSurveyVersionSummary> => {
      const asked = readQuery(query, PAGING);
      const offered = state.surveyVersions
        .filter((version) => isOnOffer(state, version))
        .sort(
          (a, b) =>
            byName(a.definition.title, b.definition.title) ||
            b.versionNumber - a.versionNumber ||
            byText(a.id, b.id),
        )
        .map(offeredVersionOf);
      return pageOf(offered, pageWindow(asked));
    },
  ),

  'GET /survey-versions/:versionId': read('HR_ADMIN', ({ state, params }) => {
    const version = rowOf(state.surveyVersions, params['versionId']);
    if (!version) {
      throw notFound();
    }
    return versionDetailOf(state, version);
  }),
};
