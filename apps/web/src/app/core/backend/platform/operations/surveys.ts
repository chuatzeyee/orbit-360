import {
  SURVEY_SORT_FIELDS,
  SURVEY_STATUSES,
  type OfferedSurveyVersionSummary,
  type Page,
  type SurveyDetail,
  type SurveyListPage,
  type SurveySummary,
  type SurveyVersionDetail,
} from '@orbit360/contract';
import { sha256Hex, surveyCanonical } from '@orbit360/engine';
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
} from '../../demo/query';
import { fieldsOf, type Asked, type Built } from '../context';
import { versionDetailOf } from '../adapters/surveys';

/**
 * Every questionnaire of the workspace is read at once (a workspace holds
 * few); the filter, the order and the page are applied here, as the list
 * page asks for them.
 */
export const surveys: Built = async (asked): Promise<SurveyListPage> => {
  const wanted = readQuery(asked.query, {
    ...PAGING,
    ...sortingBy(SURVEY_SORT_FIELDS),
    status: oneOf(SURVEY_STATUSES),
    includeArchived: trueOrFalse,
  });
  const { sort, direction } = orderOf(wanted, {
    sort: 'updatedAt',
    direction: 'desc',
  });
  const sign = direction === 'desc' ? -1 : 1;
  const all = await asked.call<{ readonly items: readonly SurveySummary[] }>(
    'surveys',
  );
  const matching = all.items
    .filter((survey) =>
      wanted.status === undefined
        ? wanted.includeArchived === true || survey.status !== 'ARCHIVED'
        : survey.status === wanted.status,
    )
    .filter((survey) => holds(survey.title, wanted.search))
    .sort(
      (a, b) =>
        sign *
          (sort === 'title'
            ? byName(a.title, b.title)
            : byText(a.updatedAt, b.updatedAt)) || sign * byText(a.id, b.id),
    );
  const draftsAreListed =
    wanted.status === undefined || wanted.status === 'DRAFT';
  return {
    ...pageOf(matching, pageWindow(wanted)),
    draftTotal: draftsAreListed
      ? matching.filter(({ status }) => status === 'DRAFT').length
      : 0,
  };
};

export const createSurvey: Built = (asked) =>
  asked.call('create_survey', { body: JSON.stringify(asked.body) });

const readSurvey = (asked: Asked): Promise<SurveyDetail> =>
  asked.call<SurveyDetail>('survey', { survey_id: asked.params['surveyId'] });

export const survey: Built = readSurvey;

export const saveSurveyDraft: Built = (asked) => {
  const { editCounter, ...draft } = fieldsOf(asked.body);
  return asked.call('save_survey_draft', {
    survey_id: asked.params['surveyId'],
    body: JSON.stringify(draft),
    edit_counter: editCounter,
  });
};

/**
 * Publishes the stored draft. The database takes the engine's canonical text
 * of the draft and freezes exactly those bytes, so what is frozen is what the
 * engine will read back; the checksum it answers with is compared with the
 * engine's own, and a difference is a fault, not a publication.
 */
export const publishSurvey: Built = async (asked) => {
  const stored = await readSurvey(asked);
  const canonicalText = surveyCanonical.canonicalOf(stored.definition);
  const published = await asked.call<{
    readonly version: { readonly id: string; readonly checksum: string };
  }>('publish_survey', {
    survey_id: asked.params['surveyId'],
    canonical_text: canonicalText,
    edit_counter: fieldsOf(asked.body)['editCounter'],
  });
  if (published.version.checksum !== sha256Hex(canonicalText)) {
    throw new Error('The published version does not have the checksum of the text sent.');
  }
  return readVersion(asked, published.version.id);
};

export const surveyVersionsOnOffer: Built = async (
  asked,
): Promise<Page<OfferedSurveyVersionSummary>> => {
  const wanted = readQuery(asked.query, PAGING);
  const offered = await asked.call<{
    readonly items: readonly OfferedSurveyVersionSummary[];
  }>('survey_versions_on_offer');
  return pageOf(offered.items, pageWindow(wanted));
};

async function readVersion(
  asked: Asked,
  versionId: string,
): Promise<SurveyVersionDetail> {
  return versionDetailOf(
    await asked.call('survey_version', { version_id: versionId }),
  );
}

export const surveyVersion: Built = (asked) =>
  readVersion(asked, asked.params['versionId']);
