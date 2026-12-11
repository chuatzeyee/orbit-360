import { isDateOnly, isId, type FieldError, type Id } from '@orbit360/contract';
import { validationFailed } from '../../answers';

/**
 * The body of a request, read as the API's validation reads it: every field
 * is declared, a field that is not declared is refused naming it, nothing is
 * converted, and every fault is gathered into one refusal with the path of
 * each field at fault (`answers.0.questionId`).
 */

/** Judges one value at a path, adding what is wrong with it. */
export type Check = (
  value: unknown,
  path: string,
  faults: FieldError[],
) => void;

const check =
  (holds: (value: unknown) => boolean, message: string): Check =>
  (value, path, faults) => {
    if (!holds(value)) {
      faults.push({ path, message });
    }
  };

export const anId: Check = check(
  (value) => isId<Id<string>>(value),
  'Must be a well-formed identifier.',
);

export const aDate: Check = check(
  (value) => isDateOnly(value),
  'Must be a calendar date, as YYYY-MM-DD.',
);

export const aNumber: Check = check(
  (value) => typeof value === 'number' && Number.isFinite(value),
  'Must be a number.',
);

export const aCount: Check = check(
  (value) => Number.isSafeInteger(value) && (value as number) >= 0,
  'Must be a whole number, 0 or more.',
);

export const someText: Check = check(
  (value) => typeof value === 'string',
  'Must be text.',
);

/** Text of at most so many characters. */
export const textUpTo = (max: number): Check =>
  check(
    (value) => typeof value === 'string' && value.length <= max,
    `Must be text of at most ${max} characters.`,
  );

/** Text of 1 to so many characters once its surrounding spaces are removed. */
export const aNameUpTo = (max: number): Check =>
  check(
    (value) =>
      typeof value === 'string' &&
      value.trim().length >= 1 &&
      value.trim().length <= max,
    `Must be 1 to ${max} characters once surrounding spaces are removed.`,
  );

export const oneOfThese = (values: readonly string[]): Check =>
  check(
    (value) => typeof value === 'string' && values.includes(value),
    `Must be one of: ${values.join(', ')}.`,
  );

/** A field that may be left out; `null` is not "left out". */
export const leftOutOr =
  (inner: Check): Check =>
  (value, path, faults) => {
    if (value !== undefined) {
      inner(value, path, faults);
    }
  };

/** A field that must be sent and may be `null`. */
export const nullOr =
  (inner: Check): Check =>
  (value, path, faults) => {
    if (value !== null) {
      inner(value, path, faults);
    }
  };

/** A field that may be left out or `null`. */
export const optionally = (inner: Check): Check => leftOutOr(nullOr(inner));

export interface ListLimits {
  readonly min?: number;
  readonly max?: number;
  /** What must not repeat among the items. */
  readonly distinctBy?: (item: unknown) => unknown;
}

/** A list within its limits, each item judged at `path.index`. */
export const aListOf =
  (item: Check, limits: ListLimits = {}): Check =>
  (value, path, faults) => {
    const { min = 0, max = Number.MAX_SAFE_INTEGER, distinctBy } = limits;
    if (!Array.isArray(value)) {
      faults.push({ path, message: 'Must be a list.' });
      return;
    }
    if (value.length < min || value.length > max) {
      faults.push({
        path,
        message:
          max === Number.MAX_SAFE_INTEGER
            ? `Must hold at least ${min}.`
            : `Must hold ${min} to ${max}.`,
      });
      return;
    }
    if (distinctBy) {
      const keys = value.map(distinctBy);
      if (new Set(keys).size !== keys.length) {
        faults.push({ path, message: 'Each may be named once.' });
        return;
      }
    }
    value.forEach((each, index) => item(each, `${path}.${index}`, faults));
  };

/** An object of exactly these fields: one that is not declared is refused by its own name. */
export const anObjectOf =
  (fields: Readonly<Record<string, Check>>): Check =>
  (value, path, faults) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      faults.push({ path: path || 'body', message: 'Must be an object.' });
      return;
    }
    const at = (name: string): string => (path ? `${path}.${name}` : name);
    const sent = value as Readonly<Record<string, unknown>>;
    for (const [name, field] of Object.entries(fields)) {
      field(sent[name], at(name), faults);
    }
    for (const name of Object.keys(sent)) {
      if (!(name in fields)) {
        faults.push({
          path: at(name),
          message: 'This operation takes no such field.',
        });
      }
    }
  };

/** The body as the type it was declared to be, or one `VALIDATION_FAILED` naming every field at fault. */
export function readBody<T>(
  body: unknown,
  fields: Readonly<Record<string, Check>>,
): T {
  const faults: FieldError[] = [];
  anObjectOf(fields)(body, '', faults);
  if (faults.length > 0) {
    throw validationFailed(faults);
  }
  return body as T;
}

/** A body that must hold nothing: an operation that takes none is sent `null` or nothing. */
export function readNoBody(body: unknown): void {
  if (body !== null && body !== undefined) {
    readBody(body, {});
  }
}
