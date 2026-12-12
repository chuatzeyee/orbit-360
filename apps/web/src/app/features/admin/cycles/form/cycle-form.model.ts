import {
  ANONYMOUS_GROUP_TYPES,
  CYCLE_DESCRIPTION_MAX_LENGTH,
  CYCLE_MINIMUM_CEILING,
  CYCLE_MINIMUM_DEFAULT,
  CYCLE_MINIMUM_FLOOR,
  CYCLE_NAME_MAX_LENGTH,
  type CreateCycleRequest,
  type CycErrorCode,
  type CyclePurpose,
  isCyclePurpose,
  RATER_GROUP_TYPES,
  type RaterGroupType,
  type SurveyVersionId,
  isDateOnly,
  isId,
} from '@orbit360/contract';
import { ApiFailure } from '../../../../core/api/api-failure';
import { explain } from '../cycle-messages';
import { FORM } from '../cycle-words';

// What was entered in the cycle form, kept apart from the request it builds. Pure functions: what the browser can tell is wrong before anything is
// sent, the request of the route, and where each field the server refuses lands. The
// server decides what a cycle may be; nothing here stands in for its rules.

/** The fields of the form, by their names in the request. */
export interface CycleFormValues {
  readonly name: string;
  readonly description: string;
  readonly surveyVersionId: string;
  /** As the date control gives it, which is already `YYYY-MM-DD`. No `Date` is made from it. */
  readonly startDate: string;
  readonly endDate: string;
  /** What the feedback is for; empty until one is chosen. */
  readonly purpose: CyclePurpose | '';
  /** The AI coach for readers of this cycle's reports. Offered only where the organisation has switched it on. */
  readonly coach: boolean;
  readonly raterGroups: readonly RaterGroupType[];
  /** As typed. */
  readonly minimum: string;
}

export type CycleFormField = keyof CycleFormValues;

/** One sentence for each field that has something wrong with it. */
export type FieldMessages = Readonly<Partial<Record<CycleFormField, string>>>;

/** The fields in the order in which the form shows them. */
export const FIELD_ORDER: readonly CycleFormField[] = [
  'name',
  'description',
  'surveyVersionId',
  'startDate',
  'endDate',
  'purpose',
  'raterGroups',
  'minimum',
];

/** A new cycle before anything is entered: every rater group, and the least minimum. */
export const NEW_CYCLE: CycleFormValues = {
  name: '',
  description: '',
  surveyVersionId: '',
  startDate: '',
  endDate: '',
  purpose: '',
  coach: false,
  raterGroups: RATER_GROUP_TYPES,
  minimum: String(CYCLE_MINIMUM_DEFAULT),
};

export function usesAnonymousGroup(groups: readonly RaterGroupType[]): boolean {
  return ANONYMOUS_GROUP_TYPES.some((group) => groups.includes(group));
}

/** The minimum as a number where it is a whole number from 3 to 10; null otherwise. */
export function minimumOf(typed: string): number | null {
  const minimum = Number(typed);
  return /^\d+$/.test(typed.trim()) &&
    minimum >= CYCLE_MINIMUM_FLOOR &&
    minimum <= CYCLE_MINIMUM_CEILING
    ? minimum
    : null;
}

/** What is wrong with the form as it stands, so far as the browser can tell. */
export function problemsOf(values: CycleFormValues): FieldMessages {
  const words = FORM.problems;
  const name = values.name.trim();
  const start = isDateOnly(values.startDate);
  const end = isDateOnly(values.endDate);
  const found: [CycleFormField, string | false][] = [
    [
      'name',
      (name === '' && words.nameMissing) ||
        (name.length > CYCLE_NAME_MAX_LENGTH && words.nameTooLong),
    ],
    [
      'description',
      values.description.length > CYCLE_DESCRIPTION_MAX_LENGTH &&
        words.descriptionTooLong,
    ],
    ['surveyVersionId', !isId(values.surveyVersionId) && words.versionMissing],
    ['startDate', !start && words.startMissing],
    [
      'endDate',
      (!end && words.endMissing) ||
        // Two dates of this form compare as text.
        (start && values.endDate <= values.startDate && words.endNotAfterStart),
    ],
    ['purpose', !isCyclePurpose(values.purpose) && words.purposeMissing],
    ['raterGroups', values.raterGroups.length === 0 && words.noGroup],
    [
      'minimum',
      usesAnonymousGroup(values.raterGroups) &&
        minimumOf(values.minimum) === null &&
        words.minimum,
    ],
  ];
  return Object.fromEntries(found.filter(([, problem]) => problem !== false));
}

/** The request of the route, or null where something the browser can tell is wrong. */
export function createRequestOf(
  values: CycleFormValues,
): CreateCycleRequest | null {
  const { surveyVersionId, startDate, endDate } = values;
  const minimum = minimumOf(values.minimum);
  const anonymous = usesAnonymousGroup(values.raterGroups);
  if (
    Object.keys(problemsOf(values)).length > 0 ||
    !isId<SurveyVersionId>(surveyVersionId) ||
    !isDateOnly(startDate) ||
    !isDateOnly(endDate) ||
    !isCyclePurpose(values.purpose)
  ) {
    return null;
  }
  const description = values.description.trim();
  return {
    name: values.name.trim(),
    ...(description ? { description } : {}),
    surveyVersionId,
    startDate,
    endDate,
    purpose: values.purpose,
    // Sent only where it is on: a backend without the coach is sent nothing it does not know.
    ...(values.coach ? { coach: true } : {}),
    raterGroups: RATER_GROUP_TYPES.filter((group) =>
      values.raterGroups.includes(group),
    ),
    // An identified group has no minimum, so none is sent for a cycle that uses no other.
    ...(anonymous && minimum !== null ? { minimum } : {}),
  };
}

/** The refusals of the route that belong beside one field of the form. */
const BESIDE: Partial<Record<CycErrorCode, CycleFormField>> = {
  CYCLE_NAME_TAKEN: 'name',
  CYCLE_SURVEY_VERSION_NOT_AVAILABLE: 'surveyVersionId',
  CYCLE_SURVEY_VERSION_FIXED: 'surveyVersionId',
};

const isFormField = (name: string): name is CycleFormField =>
  (FIELD_ORDER as readonly string[]).includes(name);

/**
 * Where a refused save lands: each field the server names, with the
 * server's sentence for it, and the two refusals of the route that concern one field.
 * Empty where the failure belongs to no field.
 */
export function refusedFields(failure: unknown): FieldMessages {
  if (!(failure instanceof ApiFailure)) {
    return {};
  }
  const beside = BESIDE[failure.code as CycErrorCode];
  if (beside) {
    const notice = explain(failure, FORM.saveFailed);
    return notice ? { [beside]: `${notice.title} ${notice.next}` } : {};
  }
  const named = failure.detailsFor('VALIDATION_FAILED')?.fields ?? [];
  return named.reduce<FieldMessages>((fields, { path, message }) => {
    // "raterGroups.1" is a problem with the rater groups.
    const field = /^[A-Za-z]+/.exec(path)?.[0] ?? '';
    return isFormField(field) && !(field in fields)
      ? { ...fields, [field]: message }
      : fields;
  }, {});
}
