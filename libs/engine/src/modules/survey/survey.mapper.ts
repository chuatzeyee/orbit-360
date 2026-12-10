import {
  isId,
  isQuestionType,
  isRatingDisplay,
  isSurveyDisplayMode,
  isSurveyStatus,
  toIsoDateTime,
  type OfferedSurveyVersionSummary,
  type OptionId,
  type PersonRef,
  type QuestionId,
  type QuestionOption,
  type RatingScale,
  type SectionId,
  type SurveyDefinition,
  type SurveyDetail,
  type SurveyId,
  type SurveyQuestion,
  type SurveySummary,
  type SurveyVersionDetail,
  type SurveyVersionId,
  type SurveyVersionOffer,
  type SurveyVersionRef,
  type UserId,
} from '@orbit360/contract';
import { narrow } from '../../common/contract/enum-guard';

/**
 * Stored rows to the contract's types, field by field. Every function returns an object literal of its contract
 * type, so a field the type does not have fails the type-check and one it
 * has cannot be forgotten. The row types below are exactly what the queries
 * of `survey-reads.ts` select: what is not on the wire is not selected.
 *
 * A stored value outside its set is a fault (`narrow`): the request ends as
 * an unexpected failure and nothing is returned.
 */

export interface StoredPerson {
  readonly id: string;
  readonly displayName: string;
}

/** The details of a draft: three columns of `surveys`. */
export interface StoredDetails {
  readonly title: string;
  readonly description: string | null;
  readonly displayMode: string;
}

export interface StoredSection {
  readonly id: string;
  readonly sectionName: string;
  readonly sectionDescription: string | null;
}

export interface StoredQuestion {
  readonly id: string;
  readonly sectionId: string;
  readonly questionTitle: string;
  readonly questionText: string;
  readonly selfText: string | null;
  readonly questionCategory: string;
  readonly type: string;
  readonly required: boolean;
  readonly ratingMin: number | null;
  readonly ratingMax: number | null;
  readonly ratingStep: number | null;
  readonly ratingDisplay: string | null;
  readonly ratingMinLabel: string | null;
  readonly ratingMaxLabel: string | null;
  readonly mcqAllowMultiple: boolean | null;
}

export interface StoredOption {
  readonly id: string;
  readonly questionId: string;
  readonly optionText: string;
}

/** The rows of a stored draft, each list in the order raters see. */
export interface StoredDraft {
  readonly sections: readonly StoredSection[];
  readonly questions: readonly StoredQuestion[];
  readonly options: readonly StoredOption[];
}

export interface StoredSurvey {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly hasDraft: boolean;
  readonly editCounter: number;
  readonly updatedAt: Date;
  readonly updatedBy: StoredPerson;
}

/** The numbers of sections and of questions of a draft or of a version. */
export interface StoredCounts {
  readonly sectionCount: number;
  readonly questionCount: number;
}

export interface StoredVersionRef {
  readonly id: string;
  readonly title: string;
  readonly versionNumber: number;
}

export interface StoredVersion extends StoredVersionRef {
  readonly surveyId: string;
  readonly contentChecksum: string;
  readonly publishedAt: Date;
  readonly publishedBy: StoredPerson;
  readonly withdrawnAt: Date | null;
  readonly withdrawnBy: StoredPerson | null;
  readonly survey: { readonly status: string; readonly editCounter: number };
}

const isWholeNumber = (value: unknown): value is number =>
  Number.isInteger(value);
const isYesOrNo = (value: unknown): value is boolean =>
  typeof value === 'boolean';

export function toPersonRef(person: StoredPerson): PersonRef {
  return {
    id: narrow(isId<UserId>, person.id, 'users.id', person.id),
    displayName: person.displayName,
  };
}

function toScale(row: StoredQuestion): RatingScale {
  return {
    min: narrow(
      isWholeNumber,
      row.ratingMin,
      'survey_questions.rating_min',
      row.id,
    ),
    max: narrow(
      isWholeNumber,
      row.ratingMax,
      'survey_questions.rating_max',
      row.id,
    ),
    step: narrow(
      isWholeNumber,
      row.ratingStep,
      'survey_questions.rating_step',
      row.id,
    ),
    minLabel: row.ratingMinLabel,
    maxLabel: row.ratingMaxLabel,
  };
}

function toOption(row: StoredOption): QuestionOption {
  return {
    id: narrow(isId<OptionId>, row.id, 'survey_question_options.id', row.id),
    text: row.optionText,
  };
}

/** One of the three members of the union, holding that member's keys and no other's. */
function toQuestion(
  row: StoredQuestion,
  options: readonly StoredOption[],
): SurveyQuestion {
  const common = {
    id: narrow(isId<QuestionId>, row.id, 'survey_questions.id', row.id),
    title: row.questionTitle,
    text: row.questionText,
    selfText: row.selfText,
    category: row.questionCategory,
    isRequired: row.required,
  };
  const type = narrow(
    isQuestionType,
    row.type,
    'survey_questions.type',
    row.id,
  );
  switch (type) {
    case 'RATING':
      return {
        ...common,
        type,
        scale: toScale(row),
        ratingDisplay: narrow(
          isRatingDisplay,
          row.ratingDisplay,
          'survey_questions.rating_display',
          row.id,
        ),
      };
    case 'MCQ':
      return {
        ...common,
        type,
        allowsMultiple: narrow(
          isYesOrNo,
          row.mcqAllowMultiple,
          'survey_questions.mcq_allow_multiple',
          row.id,
        ),
        options: options
          .filter(({ questionId }) => questionId === row.id)
          .map(toOption),
      };
    case 'TEXT':
      return { ...common, type };
  }
}

/** A stored draft as the one shape of what a survey asks. No position is carried over. */
export function toDefinition(
  details: StoredDetails,
  draft: StoredDraft,
): SurveyDefinition {
  return {
    title: details.title,
    description: details.description,
    displayMode: narrow(
      isSurveyDisplayMode,
      details.displayMode,
      'surveys.display_mode',
    ),
    sections: draft.sections.map((section) => ({
      id: narrow(isId<SectionId>, section.id, 'survey_sections.id', section.id),
      name: section.sectionName,
      description: section.sectionDescription,
      questions: draft.questions
        .filter(({ sectionId }) => sectionId === section.id)
        .map((question) => toQuestion(question, draft.options)),
    })),
  };
}

export function toVersionRef(version: StoredVersionRef): SurveyVersionRef {
  return {
    id: narrow(
      isId<SurveyVersionId>,
      version.id,
      'survey_versions.id',
      version.id,
    ),
    title: version.title,
    versionNumber: version.versionNumber,
  };
}

/** Whether a version is on offer for new cycles and, if not, why. */
export function toVersionOffer(
  surveyStatus: string,
  withdrawnAt: Date | null,
): SurveyVersionOffer {
  const isSurveyArchived =
    narrow(isSurveyStatus, surveyStatus, 'surveys.status') === 'ARCHIVED';
  const isWithdrawn = withdrawnAt !== null;
  return {
    isOnOffer: !isSurveyArchived && !isWithdrawn,
    isSurveyArchived,
    isWithdrawn,
  };
}

/** One row of the survey list. `counts` are those of the content that opening the survey shows. */
export function toSurveySummary(
  survey: StoredSurvey,
  latestVersionNumber: number | null,
  counts: StoredCounts,
): SurveySummary {
  return {
    id: narrow(isId<SurveyId>, survey.id, 'surveys.id', survey.id),
    title: survey.title,
    status: narrow(isSurveyStatus, survey.status, 'surveys.status', survey.id),
    hasDraft: survey.hasDraft,
    latestVersionNumber,
    sectionCount: counts.sectionCount,
    questionCount: counts.questionCount,
    editCounter: survey.editCounter,
    updatedBy: toPersonRef(survey.updatedBy),
    updatedAt: toIsoDateTime(survey.updatedAt),
  };
}

/** One survey in full. `definition` is its stored draft, or its latest version as read and checked. */
export function toSurveyDetail(
  survey: Omit<StoredSurvey, 'title'>,
  latestVersion: StoredVersionRef | null,
  definition: SurveyDefinition,
  isDraftUnchanged: boolean,
): SurveyDetail {
  return {
    id: narrow(isId<SurveyId>, survey.id, 'surveys.id', survey.id),
    status: narrow(isSurveyStatus, survey.status, 'surveys.status', survey.id),
    hasDraft: survey.hasDraft,
    editCounter: survey.editCounter,
    latestVersion: latestVersion === null ? null : toVersionRef(latestVersion),
    isDraftUnchanged,
    definition,
    updatedBy: toPersonRef(survey.updatedBy),
    updatedAt: toIsoDateTime(survey.updatedAt),
  };
}

/** One row of the versions on offer for new cycles. It names no person. */
export function toOfferedVersion(
  version: StoredVersionRef & { readonly publishedAt: Date },
): OfferedSurveyVersionSummary {
  return {
    ...toVersionRef(version),
    publishedAt: toIsoDateTime(version.publishedAt),
  };
}

/** One version in full. `definition` has been read from its document and its checksum compared. */
export function toVersionDetail(
  version: StoredVersion,
  definition: SurveyDefinition,
): SurveyVersionDetail {
  return {
    id: narrow(
      isId<SurveyVersionId>,
      version.id,
      'survey_versions.id',
      version.id,
    ),
    surveyId: narrow(
      isId<SurveyId>,
      version.surveyId,
      'survey_versions.survey_id',
      version.id,
    ),
    versionNumber: version.versionNumber,
    checksum: version.contentChecksum,
    publishedBy: toPersonRef(version.publishedBy),
    publishedAt: toIsoDateTime(version.publishedAt),
    offer: toVersionOffer(version.survey.status, version.withdrawnAt),
    withdrawnBy:
      version.withdrawnBy === null ? null : toPersonRef(version.withdrawnBy),
    withdrawnAt:
      version.withdrawnAt === null ? null : toIsoDateTime(version.withdrawnAt),
    surveyEditCounter: version.survey.editCounter,
    definition,
  };
}
