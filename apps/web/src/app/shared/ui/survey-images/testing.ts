import type {
  IsoDateTime,
  QuestionId,
  SectionId,
  SurveyId,
  SurveyImage,
  SurveyImageId,
  UserId,
} from '@orbit360/contract';

/** The survey the pictures of the tests belong to. */
export const PICTURE_SURVEY =
  'b1a5e0c2-6c1e-4b8e-9a51-0d6f2a7c3e10' as SurveyId;

/**
 * A picture as the API gives it, for tests. Name the item with
 * `kind` and `itemId`; anything else may be changed.
 */
export function aPicture(
  overrides: Partial<Omit<SurveyImage, 'target'>> & {
    readonly kind?: 'SECTION' | 'QUESTION';
    readonly itemId?: string;
  } = {},
): SurveyImage {
  const { kind = 'SECTION', itemId = 'section-1', ...rest } = overrides;
  const id =
    rest.id ?? ('7e0d2c51-3b9a-4f6e-8d21-5a4c9b0e1f01' as SurveyImageId);
  const revision = rest.revision ?? 1;
  const target =
    kind === 'SECTION'
      ? ({ kind, id: itemId as SectionId } as const)
      : ({ kind, id: itemId as QuestionId } as const);
  return {
    surveyId: PICTURE_SURVEY,
    position: 1,
    altText: 'A map of what the section asks',
    caption: null,
    contentType: 'image/png',
    byteSize: 20480,
    width: 1200,
    height: 800,
    updatedAt: '2026-11-29T02:00:00.000Z' as IsoDateTime,
    updatedBy: {
      id: 'a0000000-0000-4000-8000-000000000001' as UserId,
      displayName: 'Hana Lund',
    },
    ...rest,
    id,
    revision,
    target,
    contentUrl:
      rest.contentUrl ??
      `/api/v1/survey-images/${id}/content?revision=${revision}`,
  };
}
