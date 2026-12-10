import type {
  IsoDateTime,
  MultipleChoiceQuestion,
  OptionId,
  PersonRef,
  QuestionId,
  RatingQuestion,
  SectionId,
  SurveyDefinition,
  SurveyDetail,
  SurveyId,
  SurveySection,
  SurveySummary,
  SurveyVersionDetail,
  SurveyVersionId,
  TextQuestion,
  UserId,
} from '@orbit360/contract';

// What the specs of survey authoring share: values in the contract's own types. Test sources only.

/** A well-formed identifier that ends in the number given, so that a test can tell them apart. */
export function anId<T extends string>(n: number): T {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as T;
}

export const SURVEY = anId<SurveyId>(1);
export const PRIYA: PersonRef = {
  id: anId<UserId>(900),
  displayName: 'Priya Norwood',
};
export const VICTOR: PersonRef = {
  id: anId<UserId>(901),
  displayName: 'Victor Marlow',
};
export const SAVED_AT = '2026-11-26T02:42:00.000Z' as IsoDateTime; // 10:42 in product time

export function aRating(
  n: number,
  extra: Partial<RatingQuestion> = {},
): RatingQuestion {
  return {
    id: anId<QuestionId>(n),
    type: 'RATING',
    title: `Question ${n}`,
    text: `Does question ${n}.`,
    selfText: null,
    category: 'Communication',
    isRequired: true,
    scale: { min: 1, max: 5, step: 1, minLabel: null, maxLabel: null },
    ratingDisplay: 'STARS',
    ...extra,
  };
}

export function aText(
  n: number,
  extra: Partial<TextQuestion> = {},
): TextQuestion {
  return {
    id: anId<QuestionId>(n),
    type: 'TEXT',
    title: `Question ${n}`,
    text: `Says something about ${n}.`,
    selfText: null,
    category: 'In your words',
    isRequired: false,
    ...extra,
  };
}

export function aChoice(
  n: number,
  extra: Partial<MultipleChoiceQuestion> = {},
): MultipleChoiceQuestion {
  return {
    id: anId<QuestionId>(n),
    type: 'MCQ',
    title: `Question ${n}`,
    text: `Chooses for ${n}.`,
    selfText: null,
    category: 'Teamwork',
    isRequired: true,
    allowsMultiple: false,
    options: [
      { id: anId<OptionId>(n * 10 + 1), text: 'Rarely' },
      { id: anId<OptionId>(n * 10 + 2), text: 'Often' },
      { id: anId<OptionId>(n * 10 + 3), text: 'Always' },
    ],
    ...extra,
  };
}

export function aSection(
  n: number,
  extra: Partial<SurveySection> = {},
): SurveySection {
  return {
    id: anId<SectionId>(n),
    name: `Section ${n}`,
    description: null,
    questions: [aRating(n * 100 + 1)],
    ...extra,
  };
}

/** A complete survey: two sections, with one question of each type between them. */
export function aDefinition(
  extra: Partial<SurveyDefinition> = {},
): SurveyDefinition {
  return {
    title: 'Year-end 360 survey',
    description: 'What we ask at the end of the year.',
    displayMode: 'SEQUENTIAL',
    sections: [
      aSection(1, {
        name: 'Working with others',
        questions: [aRating(101), aChoice(102)],
      }),
      aSection(2, { name: 'In your words', questions: [aText(201)] }),
    ],
    ...extra,
  };
}

/** A first draft as the route sends it. */
export function aDetail(extra: Partial<SurveyDetail> = {}): SurveyDetail {
  return {
    id: SURVEY,
    status: 'DRAFT',
    hasDraft: true,
    editCounter: 7,
    latestVersion: null,
    isDraftUnchanged: false,
    definition: aDefinition(),
    updatedBy: PRIYA,
    updatedAt: SAVED_AT,
    ...extra,
  };
}

/** A survey published at version 1, with no draft in progress. */
export function aPublishedDetail(
  extra: Partial<SurveyDetail> = {},
): SurveyDetail {
  return aDetail({
    status: 'PUBLISHED',
    hasDraft: false,
    latestVersion: {
      id: anId<SurveyVersionId>(5),
      title: 'Year-end 360 survey',
      versionNumber: 1,
    },
    ...extra,
  });
}

export function aSummary(
  n: number,
  extra: Partial<SurveySummary> = {},
): SurveySummary {
  return {
    id: anId<SurveyId>(n),
    title: `Survey ${n}`,
    status: 'DRAFT',
    hasDraft: true,
    latestVersionNumber: null,
    sectionCount: 2,
    questionCount: 5,
    editCounter: 3,
    updatedBy: PRIYA,
    updatedAt: SAVED_AT,
    ...extra,
  };
}

/** The answer to a publication: version 1 of the survey. */
export function aVersion(
  extra: Partial<SurveyVersionDetail> = {},
): SurveyVersionDetail {
  return {
    id: anId<SurveyVersionId>(5),
    surveyId: SURVEY,
    versionNumber: 1,
    checksum: 'a'.repeat(64),
    publishedBy: PRIYA,
    publishedAt: SAVED_AT,
    offer: { isOnOffer: true, isSurveyArchived: false, isWithdrawn: false },
    withdrawnBy: null,
    withdrawnAt: null,
    surveyEditCounter: 9,
    definition: aDefinition(),
    ...extra,
  };
}
