import { PEOPLE_BULK_MAX } from '@orbit360/contract';
import { bulkPeopleOf, parsePeopleList } from './people-list';

describe('a pasted list of people', () => {
  it('reads tab-separated lines as a spreadsheet pastes them, in the usual order of columns', () => {
    const { people, problems } = parsePeopleList(
      'Ada Fenn\tada@north.example\tManager\t\tHead of Design\n' +
        'Bo Lund\tBo@North.example\t\tada@north.example\tDesigner\n',
    );
    expect(problems).toEqual([]);
    expect(people).toEqual([
      {
        line: 1,
        displayName: 'Ada Fenn',
        email: 'ada@north.example',
        role: 'MANAGER',
        jobTitle: 'Head of Design',
      },
      {
        line: 2,
        displayName: 'Bo Lund',
        email: 'bo@north.example',
        role: 'STAFF',
        managerEmail: 'ada@north.example',
        jobTitle: 'Designer',
      },
    ]);
  });

  it('reads commas, with double quotes round a cell that holds one', () => {
    const { people, problems } = parsePeopleList(
      '"Fenn, Ada",ada@north.example,hr administrator\n',
    );
    expect(problems).toEqual([]);
    expect(people[0]).toMatchObject({
      displayName: 'Fenn, Ada',
      role: 'HR_ADMIN',
    });
  });

  it('takes the order of the columns from a heading row, and does not read that row as a person', () => {
    const { people, problems } = parsePeopleList(
      'Email,Name,Reports to,Role\n' +
        'cy@north.example,Cy Marsh,ada@north.example,Staff\n',
    );
    expect(problems).toEqual([]);
    expect(people).toEqual([
      {
        line: 2,
        displayName: 'Cy Marsh',
        email: 'cy@north.example',
        role: 'STAFF',
        managerEmail: 'ada@north.example',
      },
    ]);
  });

  it('reads "Name <address>" and a bare address, and skips empty lines', () => {
    const { people, problems } = parsePeopleList(
      'Dee Rowe <dee@north.example>\n\n  \neli@north.example\n',
    );
    expect(problems).toEqual([]);
    expect(people.map(({ line, displayName, email }) => [line, displayName, email])).toEqual([
      [1, 'Dee Rowe', 'dee@north.example'],
      [4, 'eli', 'eli@north.example'],
    ]);
  });

  it('makes a person with no role a manager where somebody in the list reports to them', () => {
    const { people } = parsePeopleList(
      'Ada Fenn,ada@north.example\nBo Lund,bo@north.example,,ada@north.example\n' +
        'Cy Marsh,cy@north.example,staff\nDee Rowe,dee@north.example,,cy@north.example\n',
    );
    // A role that was written is kept as written.
    expect(people.map(({ role }) => role)).toEqual([
      'MANAGER',
      'STAFF',
      'STAFF',
      'STAFF',
    ]);
  });

  it('says what is wrong beside its row: no address, a bad address, an unknown role, a manager by name, the same address twice', () => {
    const { problems } = parsePeopleList(
      'Ada Fenn\n' +
        'Bo Lund,bo-at-north\n' +
        'Cy Marsh,cy@north.example,boss\n' +
        'Dee Rowe,dee@north.example,,Ada Fenn\n' +
        'Eli Shaw,CY@north.example\n' +
        'Flo Tarn,flo@north.example,,flo@north.example\n',
    );
    expect(problems.map(({ row, path }) => [row, path])).toEqual([
      [0, 'email'],
      [1, 'email'],
      [2, 'role'],
      [3, 'managerEmail'],
      [4, 'email'],
      [5, 'managerEmail'],
    ]);
    expect(problems[4].message).toBe('The same address is on line 3');
  });

  it('says so when the list is longer than one call may add', () => {
    const lines = Array.from(
      { length: PEOPLE_BULK_MAX + 1 },
      (_, at) => `Person ${at},p${at}@north.example`,
    ).join('\n');
    const { people, problems } = parsePeopleList(lines);
    expect(people).toHaveLength(PEOPLE_BULK_MAX + 1);
    expect(problems).toEqual([
      expect.objectContaining({ row: PEOPLE_BULK_MAX, path: '' }),
    ]);
  });

  it('reads nothing from nothing, and hands the call people without their line numbers', () => {
    expect(parsePeopleList('')).toEqual({ people: [], problems: [] });
    const { people } = parsePeopleList('Ada Fenn,ada@north.example');
    expect(bulkPeopleOf(people)).toEqual([
      { displayName: 'Ada Fenn', email: 'ada@north.example', role: 'STAFF' },
    ]);
  });
});
