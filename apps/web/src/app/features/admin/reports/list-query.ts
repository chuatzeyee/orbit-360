import {
  MAX_SEARCH_LENGTH,
  RATEE_REPORT_SORT_FIELDS,
  SORT_DIRECTIONS,
  type RateeReportSortField,
  type SortDirection,
} from '@orbit360/contract';

/** What the address says of the list of a cycle's reports: the page, the search and the order. */
export interface ListQuery {
  readonly page: number;
  readonly search: string;
  readonly sort: RateeReportSortField;
  readonly direction: SortDirection;
}

/** The first page, by display name, with no search: the list's own default. */
export const DEFAULT_QUERY: ListQuery = {
  page: 1,
  search: '',
  sort: 'displayName',
  direction: 'asc',
};

/** The query string as the router hands it over: anything may have been typed into it. */
export interface RawQuery {
  readonly page?: string;
  readonly search?: string;
  readonly sort?: string;
  readonly direction?: string;
}

const WHOLE_NUMBER = /^[1-9]\d*$/;

function oneOf<T extends string>(
  allowed: readonly T[],
  value: string | undefined,
): T | undefined {
  return allowed.find((candidate) => candidate === value);
}

/**
 * Reads what the address says, falling back to the default for anything it cannot
 * read. `corrected` says that the address should be rewritten to match what is shown.
 * The orders are the contract's two, so nothing derived from an answer can be one.
 */
export function readQuery(raw: RawQuery): {
  readonly query: ListQuery;
  readonly corrected: boolean;
} {
  const page =
    raw.page !== undefined && WHOLE_NUMBER.test(raw.page)
      ? Number(raw.page)
      : undefined;
  const sort = oneOf(RATEE_REPORT_SORT_FIELDS, raw.sort);
  const direction = oneOf(SORT_DIRECTIONS, raw.direction);
  const search = (raw.search ?? '').trim().slice(0, MAX_SEARCH_LENGTH);
  return {
    query: {
      page: page ?? DEFAULT_QUERY.page,
      search,
      sort: sort ?? DEFAULT_QUERY.sort,
      direction: direction ?? DEFAULT_QUERY.direction,
    },
    corrected:
      (raw.page !== undefined && page === undefined) ||
      (raw.sort !== undefined && sort === undefined) ||
      (raw.direction !== undefined && direction === undefined) ||
      search !== (raw.search ?? ''),
  };
}

/** The query parameters that say the same in the address. Whatever is the default is left out. */
export function addressOf(
  query: ListQuery,
): Readonly<Partial<Record<keyof ListQuery, string | number>>> {
  const ordered =
    query.sort !== DEFAULT_QUERY.sort ||
    query.direction !== DEFAULT_QUERY.direction;
  return {
    ...(query.page > 1 ? { page: query.page } : {}),
    ...(query.search ? { search: query.search } : {}),
    ...(ordered ? { sort: query.sort, direction: query.direction } : {}),
  };
}
