import {
  QUESTION_TYPES,
  RATING_DISPLAYS,
  SURVEY_DISPLAY_MODES,
  SURVEY_LIMITS,
  type CreateSurveyRequest,
  type FieldError,
  type SaveSurveyDraftRequest,
  type SurveyTransitionRequest,
} from '@orbit360/contract';
import { surveyDraftRules } from '@orbit360/engine';
import { validationFailed } from '../../answers';
import {
  aCount,
  aListOf,
  aNumber,
  anId,
  anObjectOf,
  leftOutOr,
  nullOr,
  oneOfThese,
  optionally,
  readBody,
  someText,
  type Check,
} from './request-body';

/**
 * The bodies of the questionnaire operations. The shape is judged here: every
 * field declared, of its type, and none besides. What the texts and scales
 * may hold is the engine's to say (`checkDraft`), which names each field at
 * fault by the same path.
 */

const aYesOrNo: Check = (value, path, faults) => {
  if (typeof value !== 'boolean') {
    faults.push({ path, message: 'Must be true or false.' });
  }
};

const QUESTION_BASE = {
  id: leftOutOr(anId),
  type: oneOfThese(QUESTION_TYPES),
  title: someText,
  text: someText,
  selfText: nullOr(someText),
  category: someText,
  isRequired: aYesOrNo,
} as const;

const QUESTION_FIELDS: Readonly<
  Record<string, Readonly<Record<string, Check>>>
> = {
  RATING: {
    ...QUESTION_BASE,
    scale: anObjectOf({
      min: aNumber,
      max: aNumber,
      step: aNumber,
      minLabel: nullOr(someText),
      maxLabel: nullOr(someText),
    }),
    ratingDisplay: oneOfThese(RATING_DISPLAYS),
  },
  TEXT: QUESTION_BASE,
  MCQ: {
    ...QUESTION_BASE,
    allowsMultiple: aYesOrNo,
    options: aListOf(anObjectOf({ id: leftOutOr(anId), text: someText }), {
      min: SURVEY_LIMITS.minOptions,
      max: SURVEY_LIMITS.maxOptions,
    }),
  },
};

/** A question is judged by the fields of its own type; one of no known type is at fault for that alone. */
const aQuestion: Check = (value, path, faults) => {
  const type = (value as { type?: unknown } | null)?.type;
  const fields =
    typeof type === 'string' && Object.hasOwn(QUESTION_FIELDS, type)
      ? QUESTION_FIELDS[type]
      : null;
  if (fields === null) {
    QUESTION_BASE.type(type, `${path}.type`, faults);
  } else {
    anObjectOf(fields)(value, path, faults);
  }
};

const DRAFT_FIELDS = {
  editCounter: aCount,
  title: someText,
  description: nullOr(someText),
  displayMode: oneOfThese(SURVEY_DISPLAY_MODES),
  sections: aListOf(
    anObjectOf({
      id: leftOutOr(anId),
      name: someText,
      description: nullOr(someText),
      questions: aListOf(aQuestion),
    }),
    { max: SURVEY_LIMITS.maxSections },
  ),
} as const;

/** The draft as it is stored, or one refusal naming every field that breaks a content rule. */
export function validDraft(
  given: surveyDraftRules.DraftContent,
): surveyDraftRules.DraftContent {
  const { draft, fields } = surveyDraftRules.checkDraft(given);
  if (fields.length > 0) {
    throw validationFailed(fields as readonly FieldError[]);
  }
  return draft;
}

export const readCreateSurvey = (body: unknown): CreateSurveyRequest =>
  readBody<CreateSurveyRequest>(body, {
    title: someText,
    description: optionally(someText),
    displayMode: leftOutOr(oneOfThese(SURVEY_DISPLAY_MODES)),
  });

export const readSaveDraft = (body: unknown): SaveSurveyDraftRequest =>
  readBody<SaveSurveyDraftRequest>(body, DRAFT_FIELDS);

export const readTransition = (body: unknown): SurveyTransitionRequest =>
  readBody<SurveyTransitionRequest>(body, { editCounter: aCount });
