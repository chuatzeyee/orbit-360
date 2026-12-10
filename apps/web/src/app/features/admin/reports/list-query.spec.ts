import { DEFAULT_QUERY, addressOf, readQuery } from './list-query';

describe('readQuery', () => {
  it('an address that says nothing gives the first page, by name, with no search', () => {
    expect(readQuery({})).toEqual({ query: DEFAULT_QUERY, corrected: false });
  });

  it('reads the page, the search and the order the address names', () => {
    expect(
      readQuery({
        page: '2',
        search: 'tan',
        sort: 'completion',
        direction: 'desc',
      }),
    ).toEqual({
      query: { page: 2, search: 'tan', sort: 'completion', direction: 'desc' },
      corrected: false,
    });
  });

  it.each([
    [{ page: '0' }],
    [{ page: '-3' }],
    [{ page: '2.5' }],
    [{ page: 'two' }],
    [{ sort: 'average' }],
    [{ sort: 'overallScore' }],
    [{ direction: 'up' }],
  ])(
    '%o falls back to the default, and says that the address needs correcting',
    (raw) => {
      expect(readQuery(raw)).toEqual({ query: DEFAULT_QUERY, corrected: true });
    },
  );

  it('knows no order by anything derived from an answer', () => {
    for (const sort of ['average', 'overall', 'rating', 'score']) {
      expect(readQuery({ sort }).query.sort).toBe('displayName');
    }
  });

  it('trims the search, and cuts one that is longer than the contract allows', () => {
    expect(readQuery({ search: '  tan  ' })).toEqual({
      query: { ...DEFAULT_QUERY, search: 'tan' },
      corrected: true,
    });
    expect(readQuery({ search: 'a'.repeat(201) }).query.search).toHaveLength(
      200,
    );
  });
});

describe('addressOf', () => {
  it('leaves out of the address whatever is the default', () => {
    expect(addressOf(DEFAULT_QUERY)).toEqual({});
  });

  it('writes the page, the search and the order', () => {
    expect(
      addressOf({
        page: 3,
        search: 'tan',
        sort: 'completion',
        direction: 'desc',
      }),
    ).toEqual({
      page: 3,
      search: 'tan',
      sort: 'completion',
      direction: 'desc',
    });
  });

  it('writes both parts of an order by name from Z to A', () => {
    expect(addressOf({ ...DEFAULT_QUERY, direction: 'desc' })).toEqual({
      sort: 'displayName',
      direction: 'desc',
    });
  });
});
