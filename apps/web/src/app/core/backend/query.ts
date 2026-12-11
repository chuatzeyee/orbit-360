import {
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  MAX_SEARCH_LENGTH,
  SORT_DIRECTIONS,
  isId,
  type FieldError,
  type Id,
  type Page,
  type SortDirection,
} from '@orbit360/contract';
import { validationFailed, type BackendRequest } from './answers';

/**
 * Query parameters, read as the API reads them: an operation declares each
 * one it takes and how it is read, a parameter it does not declare is refused
 * naming it, and a value outside its bounds is refused, never reduced.
 */

/** Reads one parameter's text, or says what is wrong with it. */
export type Reader<T> = (text: string) => T | Problem;

/** What is wrong with a value, in words that can be shown beside it. */
export class Problem {
  constructor(readonly message: string) {}
}

export const wholeNumber =
  (min: number, max = Number.MAX_SAFE_INTEGER): Reader<number> =>
  (text) => {
    const value = /^\d+$/.test(text) ? Number(text) : Number.NaN;
    return Number.isSafeInteger(value) && value >= min && value <= max
      ? value
      : new Problem(
          max === Number.MAX_SAFE_INTEGER
            ? `Must be a whole number, ${min} or more.`
            : `Must be a whole number from ${min} to ${max}.`,
        );
  };

export const oneOf =
  <const Values extends readonly string[]>(
    values: Values,
  ): Reader<Values[number]> =>
  (text) =>
    values.includes(text)
      ? (text as Values[number])
      : new Problem(`Must be one of: ${values.join(', ')}.`);

export const trueOrFalse: Reader<boolean> = (text) =>
  text === 'true' || text === 'false'
    ? text === 'true'
    : new Problem('Must be true or false.');

export const identifier =
  <T extends Id<string>>(): Reader<T> =>
  (text) =>
    isId<T>(text) ? text : new Problem('Must be a well-formed identifier.');

/** Search text: trimmed, then 1 to 200 characters. Empty text is refused, because nothing sent is ignored. */
export const searchText: Reader<string> = (text) => {
  const trimmed = text.trim();
  return trimmed.length >= 1 && trimmed.length <= MAX_SEARCH_LENGTH
    ? trimmed
    : new Problem(`Must be 1 to ${MAX_SEARCH_LENGTH} characters.`);
};

type Declared = Readonly<Record<string, Reader<unknown>>>;

type Read<D extends Declared> = {
  readonly [Name in keyof D]?: D[Name] extends Reader<infer T> ? T : never;
};

/**
 * The parameters an operation declares, each read by its reader. Every fault
 * is gathered into one `VALIDATION_FAILED`, one entry for each parameter.
 */
export function readQuery<D extends Declared>(
  query: BackendRequest['query'],
  declared: D,
): Read<D> {
  const faults: FieldError[] = [];
  const read: Record<string, unknown> = {};
  for (const [name, values] of query) {
    const reader = declared[name];
    if (reader === undefined) {
      faults.push({
        path: name,
        message: 'This operation takes no such parameter.',
      });
      continue;
    }
    if (values.length !== 1) {
      faults.push({ path: name, message: 'Must be sent once.' });
      continue;
    }
    const value = reader(values[0]);
    if (value instanceof Problem) {
      faults.push({ path: name, message: value.message });
    } else {
      read[name] = value;
    }
  }
  if (faults.length > 0) {
    throw validationFailed(faults);
  }
  return read as Read<D>;
}

/** The paging parameters every paged list declares. */
export const PAGING = {
  page: wholeNumber(1),
  pageSize: wholeNumber(1, MAX_PAGE_SIZE),
} as const;

/** The sorting and searching parameters of a list that sorts by these fields. */
export const sortingBy = <const Fields extends readonly string[]>(
  fields: Fields,
) =>
  ({
    sort: oneOf(fields),
    direction: oneOf(SORT_DIRECTIONS),
    search: searchText,
  }) as const;

/** The part of a list one request asks for. */
export interface PageWindow {
  readonly page: number;
  readonly pageSize: number;
}

/** The page and page size that apply: those asked for, or page 1 and the list's own default size. */
export function pageWindow(
  asked: { readonly page?: number; readonly pageSize?: number },
  defaultPageSize: number = DEFAULT_PAGE_SIZE,
): PageWindow {
  return {
    page: asked.page ?? DEFAULT_PAGE,
    pageSize: asked.pageSize ?? defaultPageSize,
  };
}

/** One page of a list already in order. A page beyond the last holds no items and the true total. */
export function pageOf<T>(
  ordered: readonly T[],
  { page, pageSize }: PageWindow,
): Page<T> {
  const from = (page - 1) * pageSize;
  return {
    items: ordered.slice(from, from + pageSize),
    total: ordered.length,
    page,
    pageSize,
  };
}

/** One sort field and its direction. */
export interface ListOrder<Field extends string> {
  readonly sort: Field;
  readonly direction: SortDirection;
}

/**
 * The order that applies: the field asked for, ascending unless stated, or
 * the list's own default. A direction sent without a field is refused.
 */
export function orderOf<Field extends string>(
  asked: { readonly sort?: Field; readonly direction?: SortDirection },
  fallback: ListOrder<Field>,
): ListOrder<Field> {
  if (asked.sort === undefined) {
    if (asked.direction !== undefined) {
      throw validationFailed([
        { path: 'direction', message: 'Must be sent together with sort.' },
      ]);
    }
    return fallback;
  }
  return { sort: asked.sort, direction: asked.direction ?? 'asc' };
}

const names = new Intl.Collator('en', { sensitivity: 'base' });

/** Two names in order, without regard to letter case. */
export const byName = (a: string, b: string): number => names.compare(a, b);

/** Two identifiers, moments or dates in their wire forms, which compare correctly as text. */
export const byText = (a: string, b: string): number =>
  a < b ? -1 : a > b ? 1 : 0;

/** Whether the text holds what was searched for, without regard to letter case. */
export const holds = (text: string, search: string | undefined): boolean =>
  search === undefined ||
  text.toLocaleLowerCase().includes(search.toLocaleLowerCase());
