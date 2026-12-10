import { convertToParamMap } from '@angular/router';
import type { OrgUnitId, UserId } from '@orbit360/contract';
import {
  DEFAULT_QUERY,
  addressOf,
  isNarrowed,
  queryFromAddress,
  requestOf,
} from './people-query';

const AISHA = '11111111-1111-4111-8111-111111111111' as UserId;
const DELIVERY = '22222222-2222-4222-8222-222222222222' as OrgUnitId;
const read = (params: Record<string, string>) =>
  queryFromAddress(convertToParamMap(params));

describe('the query of the people list', () => {
  it('with nothing in the address: active people, by display name, the first page', () => {
    expect(read({})).toEqual(DEFAULT_QUERY);
    expect(DEFAULT_QUERY).toEqual({
      search: '',
      role: null,
      status: 'ACTIVE',
      divisionId: null,
      managerId: null,
      sort: 'displayName',
      direction: 'asc',
      page: 1,
    });
  });

  it('reads the whole query from the address', () => {
    expect(
      read({
        search: 'tan',
        role: 'MANAGER',
        status: 'DEACTIVATED',
        divisionId: DELIVERY,
        managerId: AISHA,
        sort: 'division',
        direction: 'desc',
        page: '3',
      }),
    ).toEqual({
      search: 'tan',
      role: 'MANAGER',
      status: 'DEACTIVATED',
      divisionId: DELIVERY,
      managerId: AISHA,
      sort: 'division',
      direction: 'desc',
      page: 3,
    });
  });

  it('writes it back so that a reload or a bookmark shows the same people, leaving out what is as it would be anyway', () => {
    const query = read({
      search: 'tan',
      role: 'MANAGER',
      status: 'ALL',
      page: '2',
    });

    expect(addressOf(query)).toEqual({
      search: 'tan',
      role: 'MANAGER',
      status: 'ALL',
      page: 2,
    });
    expect(
      read(
        Object.fromEntries(
          Object.entries(addressOf(query)).map(([k, v]) => [k, String(v)]),
        ),
      ),
    ).toEqual(query);
    expect(addressOf(DEFAULT_QUERY)).toEqual({});
  });

  it.each([
    ['a role outside the four', { role: 'OWNER' }],
    ['a status outside its set', { status: 'SOME' }],
    ['a field the list is not sorted by', { sort: 'email' }],
    ['a direction outside its two', { direction: 'sideways' }],
    ['a page that is not a whole number from 1', { page: '0' }],
    ['a page that is not a number', { page: 'two' }],
    ['a manager that is not an identifier', { managerId: 'aisha' }],
    ['a Division that is not an identifier', { divisionId: 'DELIVERY' }],
  ])('reads %s as if it were not in the address', (_what, params) => {
    expect(read(params)).toEqual(DEFAULT_QUERY);
  });

  it('removes spaces round a search, and reads an empty one as none', () => {
    expect(read({ search: '  tan  ' }).search).toBe('tan');
    expect(read({ search: '   ' }).search).toBe('');
  });

  it('asks the route for exactly what is in force, and states the page', () => {
    expect(requestOf(DEFAULT_QUERY)).toEqual({ page: 1 });
    expect(
      requestOf(
        read({
          search: 'tan',
          role: 'MANAGER',
          status: 'ALL',
          divisionId: DELIVERY,
          managerId: AISHA,
          sort: 'username',
          direction: 'desc',
          page: '2',
        }),
      ),
    ).toEqual({
      search: 'tan',
      role: 'MANAGER',
      status: 'ALL',
      divisionId: DELIVERY,
      managerId: AISHA,
      sort: 'username',
      direction: 'desc',
      page: 2,
    });
  });

  it('sends a direction only with a sort field', () => {
    expect(requestOf(read({ direction: 'desc' }))).toEqual({
      sort: 'displayName',
      direction: 'desc',
      page: 1,
    });
    expect(requestOf(read({ sort: 'division' }))).toEqual({
      sort: 'division',
      page: 1,
    });
  });

  it('knows when a search or a filter is in force, which the order and the page are not', () => {
    expect(isNarrowed(DEFAULT_QUERY)).toBe(false);
    expect(isNarrowed(read({ sort: 'username', page: '4' }))).toBe(false);
    const narrowing: Record<string, string>[] = [
      { search: 'tan' },
      { role: 'STAFF' },
      { status: 'ALL' },
      { divisionId: DELIVERY },
      { managerId: AISHA },
    ];
    for (const params of narrowing) {
      expect(isNarrowed(read(params))).toBe(true);
    }
  });
});
