import type { QuestionType, RatingDisplay, SurveyDisplayMode, SurveyStatus } from '@orbit360/contract';
import type { StatusKind, StatusShape } from '../../../../shared/ui';

// Stand-in: the labels of this feature's enumerated values, until
// The design system defines every label in one module. Replaced.
// The words are those of the rule.

/** A survey's state as a shape and a word, never colour alone. */
export const SURVEY_STATUS: Readonly<
  Record<SurveyStatus, { readonly shape: StatusShape; readonly kind: StatusKind; readonly word: string }>
> = {
  DRAFT: { shape: 'hollow', kind: 'draft', word: 'Draft' },
  PUBLISHED: { shape: 'filled', kind: 'published', word: 'Published' },
  ARCHIVED: { shape: 'plain', kind: 'archived', word: 'Archived' },
};

/** The line under Published while a new draft of the survey is being prepared. */
export const DRAFT_IN_PROGRESS = 'Draft in progress';

export const DISPLAY_MODE_LABEL: Readonly<Record<SurveyDisplayMode, string>> = {
  SEQUENTIAL: 'One section at a time',
  ALL_AT_ONCE: 'All on one page',
};

export const QUESTION_TYPE_LABEL: Readonly<Record<QuestionType, string>> = {
  RATING: 'Rating',
  TEXT: 'Text',
  MCQ: 'Multiple choice',
};

export const RATING_DISPLAY_LABEL: Readonly<Record<RatingDisplay, string>> = {
  STARS: 'Stars',
  NUMERIC: 'Numbered buttons',
  SLIDER: 'Slider',
};
