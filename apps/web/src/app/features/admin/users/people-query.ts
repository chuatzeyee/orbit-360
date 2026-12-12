import type { ParamMap, Params } from '@angular/router';
import {
  PERSON_SORT_FIELDS,
  PERSON_STATUS_FILTERS,
  USER_ROLES,
  type PersonListRequest,
  type PersonSortField,
  type PersonStatusFilter,
  type SortDirection,
  type OrgUnitId,
  type UserId,
  type UserRole,
  isId,
} from '@orbit360/contract';

// The query of the people list, which the address holds whole: a reload
// or a bookmark shows the same people. Pure functions; the server decides what a query
// may be, and anything in an address that is not a value of the contract is read as
// if it were not there.

export interface PeopleQuery {
  /** Any part of a display name, a username or an e-mail address; '' where there is none. */
  readonly search: string;
  readonly role: UserRole | null;
  readonly status: PersonStatusFilter;
  /** People who hold this entry of the organisation list, or one below it. */
  readonly unitId: OrgUnitId | null;
  /** People whose recorded manager this person is. */
  readonly managerId: UserId | null;
  readonly sort: PersonSortField;
  readonly direction: SortDirection;
  readonly page: number;
}

/** What the list shows where the address says nothing: active people, by display name. */
export const DEFAULT_QUERY: PeopleQuery = {
  search: '',
  role: null,
  status: 'ACTIVE',
  unitId: null,
  managerId: null,
  sort: 'displayName',
  direction: 'asc',
  page: 1,
};

function oneOf<T extends string>(
  values: readonly T[],
  value: string | null,
): T | null {
  return values.find((candidate) => candidate === value) ?? null;
}

export function queryFromAddress(params: ParamMap): PeopleQuery {
  const page = Number(params.get('page'));
  const managerId = params.get('managerId');
  const unitId = params.get('unitId');
  return {
    search: params.get('search')?.trim() ?? '',
    role: oneOf(USER_ROLES, params.get('role')),
    status:
      oneOf(PERSON_STATUS_FILTERS, params.get('status')) ??
      DEFAULT_QUERY.status,
    unitId: isId<OrgUnitId>(unitId) ? unitId : null,
    managerId: isId<UserId>(managerId) ? managerId : null,
    sort: oneOf(PERSON_SORT_FIELDS, params.get('sort')) ?? DEFAULT_QUERY.sort,
    direction: params.get('direction') === 'desc' ? 'desc' : 'asc',
    page: Number.isInteger(page) && page >= 1 ? page : DEFAULT_QUERY.page,
  };
}

/** Only what differs from the list as it stands unasked, so that a parameter is never empty. */
function stated(query: PeopleQuery): Partial<PeopleQuery> {
  return Object.fromEntries(
    Object.entries(query).filter(
      ([name, value]) => value !== DEFAULT_QUERY[name as keyof PeopleQuery],
    ),
  );
}

/** The query as the parameters of the list's address. */
export function addressOf(query: PeopleQuery): Params {
  return stated(query);
}

/** The query as the route is asked: a direction goes only with its sort field, and the page is always stated. */
export function requestOf(query: PeopleQuery): PersonListRequest {
  const { sort, direction, ...filters } = stated(query);
  return {
    ...(filters as PersonListRequest),
    ...(sort || direction ? { sort: query.sort } : {}),
    ...(direction ? { direction } : {}),
    page: query.page,
  };
}

/** Whether a search or a filter is in force, so that an empty list can offer to clear it. */
export function isNarrowed({
  search,
  role,
  status,
  unitId,
  managerId,
}: PeopleQuery): boolean {
  return (
    search !== '' ||
    role !== null ||
    status !== DEFAULT_QUERY.status ||
    unitId !== null ||
    managerId !== null
  );
}
