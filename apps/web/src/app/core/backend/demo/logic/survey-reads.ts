import type {
  SurveyDefinition,
  SurveyDetail,
  SurveySummary,
  SurveyVersionDetail,
} from '@orbit360/contract';
import { surveyCanonical, surveyMapper } from '@orbit360/engine';
import { notFound } from '../../answers';
import type { ReadState, SurveyRow, SurveyVersionRow, UserRow } from '../state';
import { rowOf } from '../store';
import { userOf } from './people';

/**
 * Questionnaires and their versions as they are read: the joins a database
 * would make, and the engine's mapper for every answer. A questionnaire's
 * title is its draft's while it has one, and its latest version's otherwise.
 */

/** The questionnaire with the identifier, or the refusal for none. */
export function surveyOf(state: ReadState, id: string): SurveyRow {
  const survey = rowOf(state.surveys, id);
  if (!survey) {
    throw notFound();
  }
  return survey;
}

/** The latest version of a questionnaire, or `null` where it has none. */
export function latestVersionOf(
  state: ReadState,
  surveyId: string,
): SurveyVersionRow | null {
  return state.surveyVersions
    .filter((version) => version.surveyId === surveyId)
    .reduce<SurveyVersionRow | null>(
      (latest, version) =>
        latest === null || version.versionNumber > latest.versionNumber
          ? version
          : latest,
      null,
    );
}

/** What the questionnaire holds now: its draft, or its latest version where it has none. */
export function definitionOf(
  state: ReadState,
  survey: SurveyRow,
): SurveyDefinition {
  const definition =
    survey.draft ?? latestVersionOf(state, survey.id)?.definition;
  if (!definition) {
    throw new Error('A questionnaire has neither a draft nor a version.');
  }
  return definition;
}

export const titleOf = (state: ReadState, survey: SurveyRow): string =>
  definitionOf(state, survey).title;

function personOf(state: ReadState, id: string): UserRow {
  const person = userOf(state, id);
  if (!person) {
    throw new Error('A questionnaire names a person not kept.');
  }
  return person;
}

/** A questionnaire as the engine's mapper reads it. */
function storedOf(
  state: ReadState,
  survey: SurveyRow,
): surveyMapper.StoredSurvey {
  return {
    id: survey.id,
    title: titleOf(state, survey),
    status: survey.status,
    hasDraft: survey.draft !== null,
    editCounter: survey.editCounter,
    updatedAt: new Date(survey.updatedAt),
    updatedBy: personOf(state, survey.updatedById),
  };
}

const versionRefOf = (
  version: SurveyVersionRow,
): surveyMapper.StoredVersionRef => ({
  id: version.id,
  title: version.definition.title,
  versionNumber: version.versionNumber,
});

/** How many sections and questions a definition holds. */
export function countsOf(
  definition: SurveyDefinition,
): surveyMapper.StoredCounts {
  return {
    sectionCount: definition.sections.length,
    questionCount: definition.sections.reduce(
      (count, { questions }) => count + questions.length,
      0,
    ),
  };
}

/** One row of the list of questionnaires. */
export function surveySummaryOf(
  state: ReadState,
  survey: SurveyRow,
): SurveySummary {
  return surveyMapper.toSurveySummary(
    storedOf(state, survey),
    latestVersionOf(state, survey.id)?.versionNumber ?? null,
    countsOf(definitionOf(state, survey)),
  );
}

/** One questionnaire in full: its draft, or its latest version where it has none. */
export function surveyDetailOf(
  state: ReadState,
  survey: SurveyRow,
): SurveyDetail {
  const latest = latestVersionOf(state, survey.id);
  const isDraftUnchanged =
    survey.draft !== null &&
    latest !== null &&
    surveyCanonical.checksumOf(survey.draft) === latest.checksum;
  return surveyMapper.toSurveyDetail(
    storedOf(state, survey),
    latest && versionRefOf(latest),
    definitionOf(state, survey),
    isDraftUnchanged,
  );
}

/** Whether a version may be bound to a new cycle: not withdrawn, of a questionnaire not archived. */
export function isOnOffer(
  state: ReadState,
  version: SurveyVersionRow,
): boolean {
  return (
    version.withdrawnAt === null &&
    rowOf(state.surveys, version.surveyId)?.status !== 'ARCHIVED'
  );
}

/** A version as a list of those on offer reads it. */
export const offeredVersionOf = (version: SurveyVersionRow) =>
  surveyMapper.toOfferedVersion({
    ...versionRefOf(version),
    publishedAt: new Date(version.publishedAt),
  });

/** One version in full, with whether it is on offer. */
export function versionDetailOf(
  state: ReadState,
  version: SurveyVersionRow,
): SurveyVersionDetail {
  const survey = surveyOf(state, version.surveyId);
  const withdrawnBy = userOf(state, version.withdrawnById ?? null);
  return surveyMapper.toVersionDetail(
    {
      ...versionRefOf(version),
      surveyId: version.surveyId,
      contentChecksum: version.checksum,
      publishedAt: new Date(version.publishedAt),
      publishedBy: personOf(state, version.publishedById),
      withdrawnAt:
        version.withdrawnAt === null ? null : new Date(version.withdrawnAt),
      withdrawnBy: withdrawnBy ?? null,
      survey: { status: survey.status, editCounter: survey.editCounter },
    },
    version.definition,
  );
}
