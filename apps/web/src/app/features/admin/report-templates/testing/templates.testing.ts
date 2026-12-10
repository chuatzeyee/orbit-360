import {
  STANDARD_REPORT_TEMPLATE_ID,
  STANDARD_REPORT_TEMPLATE_NAME,
  type IsoDateTime,
  type QuestionId,
  type ReportTemplateDefinition,
  type ReportTemplateDetail,
  type ReportTemplateId,
  type ReportTemplateSummary,
  type ReportTemplateVersionId,
  type SectionId,
  type SurveyDefinition,
  type SurveyId,
  type UserId,
} from '@orbit360/contract';

// What the specs of the report templates pages share. Test sources only; every name and
// question here is invented.

export const TEMPLATE_ID = 't-1' as ReportTemplateId;
export const SURVEY_ID = 's-1' as SurveyId;

/** The standard template's definition, as the server sends it. */
export const STANDARD_DEFINITION: ReportTemplateDefinition = {
  schemaVersion: 1,
  blocks: [
    { kind: 'HEAD' },
    { kind: 'SUMMARY', beside: false, title: 'Summary' },
    { kind: 'WITHHELD_NOTICE', beside: false },
    { kind: 'HIGHLIGHTS', beside: true, title: 'Highlights' },
    {
      kind: 'WHO_RESPONDED',
      beside: false,
      title: 'Who responded',
      commentCounts: false,
      commentLabel: null,
    },
    {
      kind: 'BY_COMPETENCY',
      beside: false,
      title: 'By category',
      order: 'AS_DEFINED',
    },
    {
      kind: 'BY_RATER_GROUP',
      beside: true,
      title: 'By rater group',
      level: 'COMPETENCIES',
      mapKeys: null,
      showing: 'FIGURES',
      bandSchemeKey: null,
    },
    { kind: 'SPREAD', beside: false, title: 'Spread of ratings' },
    {
      kind: 'QUESTION_BY_QUESTION',
      beside: false,
      title: 'Question by question',
      filter: {
        sectionIds: null,
        categories: null,
        questionTypes: null,
        competencyQuestionsByMap: false,
      },
      showDistributions: false,
      showOthersFigure: true,
      showBand: false,
      showGroupFigures: true,
      bandSchemeKey: null,
    },
    {
      kind: 'COMMENTS',
      beside: false,
      title: 'Comments',
      questionIds: null,
      groups: null,
    },
    {
      kind: 'ANONYMITY_ACCOUNT',
      beside: false,
      title: 'How anonymity works in this report',
    },
  ],
  parts: [],
  scoring: {
    othersGroups: ['MANAGER', 'PEER', 'DIRECT_REPORT'],
    combineGroups: 'POOLED',
    groupWeights: null,
    competencies: null,
    withinCompetency: 'POOLED',
    overall: 'SAME_AS_COMPETENCY',
    reversedQuestionIds: [],
    notApplicable: [],
  },
  display: { decimalPlaces: 1, figures: 'NATIVE' },
  gap: {
    threshold: 1,
    selfAboveWords: 'Others rate it lower.',
    selfBelowWords: 'Others rate it higher.',
  },
  minimums: { figures: null, comments: null },
  bandSets: [],
  bandSchemes: [],
  maps: null,
  labels: null,
  shortLabels: [],
};

/** A definition with one band set and one scheme, so that bands can be chosen. */
export const BANDED_DEFINITION: ReportTemplateDefinition = {
  ...STANDARD_DEFINITION,
  bandSets: [
    {
      key: 'set-1',
      name: 'Main bands',
      direction: 'HIGHER_IS_FAVOURABLE',
      bands: [
        { label: 'Develop', lowerBound: 1, meaning: 'AREA_TO_DEVELOP' },
        { label: 'Solid', lowerBound: 3, meaning: 'NEITHER' },
        { label: 'Strong', lowerBound: 4, meaning: 'STRENGTH' },
      ],
    },
  ],
  bandSchemes: [
    {
      key: 'scheme-1',
      name: 'Main scheme',
      defaultBandSetKey: 'set-1',
      byMap: [],
    },
  ],
};

export function aSummary(
  overrides: Partial<ReportTemplateSummary> = {},
): ReportTemplateSummary {
  return {
    id: TEMPLATE_ID,
    name: 'Team 360 report',
    description: null,
    scope: 'SURVEY',
    survey: { id: SURVEY_ID, title: 'Team 360' },
    isStandard: false,
    state: 'NEVER_PUBLISHED',
    latestVersionNumber: null,
    hasDraft: true,
    boundCycleCount: 0,
    updatedAt: '2026-12-01T02:00:00.000Z' as IsoDateTime,
    ...overrides,
  };
}

export const STANDARD_SUMMARY: ReportTemplateSummary = aSummary({
  id: STANDARD_REPORT_TEMPLATE_ID,
  name: STANDARD_REPORT_TEMPLATE_NAME,
  scope: 'GENERAL',
  survey: null,
  isStandard: true,
  state: 'PUBLISHED',
  latestVersionNumber: 1,
  hasDraft: false,
  boundCycleCount: 4,
});

export function aDetail(
  definition: ReportTemplateDefinition = STANDARD_DEFINITION,
  overrides: Partial<ReportTemplateDetail> = {},
): ReportTemplateDetail {
  return {
    ...aSummary(),
    draft: { definition, copyrightLine: null, editCounter: 3, problems: [] },
    versions: [],
    createdBy: { id: 'u-1' as UserId, displayName: 'Latha Penhale' },
    createdAt: '2026-12-01T01:00:00.000Z' as IsoDateTime,
    ...overrides,
  };
}

/** A published template whose latest version is 2, with no draft. */
export function aPublishedDetail(): ReportTemplateDetail {
  return aDetail(STANDARD_DEFINITION, {
    state: 'PUBLISHED',
    latestVersionNumber: 2,
    hasDraft: false,
    draft: null,
    versions: [
      {
        id: 'v-2' as ReportTemplateVersionId,
        versionNumber: 2,
        publishedAt: '2026-12-01T03:00:00.000Z' as IsoDateTime,
        publishedBy: null,
        onOffer: true,
        contentChecksum: 'a'.repeat(64),
      },
    ],
  });
}

export const Q1 = 'q-1' as QuestionId;
export const Q2 = 'q-2' as QuestionId;
export const Q3 = 'q-3' as QuestionId;
export const Q4 = 'q-4' as QuestionId;

const scale = { min: 1, max: 5, step: 1, minLabel: null, maxLabel: null };
const rating = (id: QuestionId, title: string, category: string) => ({
  id,
  title,
  text: `${title}?`,
  selfText: null,
  category,
  isRequired: true,
  type: 'RATING' as const,
  scale,
  ratingDisplay: 'NUMERIC' as const,
});

/** The survey the template is for: three rating questions and one text question. */
export const SURVEY_DEFINITION: SurveyDefinition = {
  title: 'Team 360',
  description: null,
  displayMode: 'SEQUENTIAL',
  sections: [
    {
      id: 'sec-1' as SectionId,
      name: 'Leading others',
      description: null,
      questions: [
        rating(Q1, 'Gives useful feedback', 'Developing people'),
        rating(Q2, 'Develops others', 'Developing people'),
        rating(Q3, 'Sets direction', 'Direction'),
        {
          id: Q4,
          title: 'What should they keep doing',
          text: 'What should they keep doing?',
          selfText: null,
          category: 'Comments',
          isRequired: false,
          type: 'TEXT',
        },
      ],
    },
  ],
};
