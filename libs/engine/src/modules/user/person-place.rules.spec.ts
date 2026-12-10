import { judgePlace, type PlaceEntry } from './person-place.rules';

const entry = (
  id: string,
  level: string,
  parentId: string | null,
  isActive = true,
): PlaceEntry => ({ id, level, parentId, isActive, name: id, code: id });

const LIST = [
  entry('d1', 'DIVISION', null),
  entry('d2', 'DIVISION', null),
  entry('b1', 'BRANCH', 'd1'),
  entry('b2', 'BRANCH', 'd2'),
  entry('u1', 'UNIT', 'b1'),
  entry('old', 'BRANCH', 'd1', false),
];
const entryOf = (id: string) => LIST.find((each) => each.id === id);
const place = (
  divisionId: string | null,
  branchId: string | null = null,
  unitId: string | null = null,
) => ({ divisionId, branchId, unitId });

describe("a person's place in the organisation", () => {
  it('accepts no place, a Division alone, and each level within the one above', () => {
    expect(judgePlace(place(null), entryOf)).toBeNull();
    expect(judgePlace(place('d1'), entryOf)).toBeNull();
    expect(judgePlace(place('d1', 'b1', 'u1'), entryOf)).toBeNull();
  });

  it('refuses a lower level without the higher, naming the lower', () => {
    expect(judgePlace(place(null, 'b1'), entryOf)).toEqual({
      field: 'branchId',
      message: 'Choose a Division first.',
    });
    expect(judgePlace(place('d1', null, 'u1'), entryOf)?.field).toBe('unitId');
  });

  it('refuses an entry that is not in the list or is of another level', () => {
    expect(judgePlace(place('nobody'), entryOf)?.field).toBe('divisionId');
    expect(judgePlace(place('b1'), entryOf)?.message).toBe(
      'Choose a Division from the organisation list.',
    );
  });

  it('refuses an entry that is not within the one chosen above it', () => {
    expect(judgePlace(place('d1', 'b2'), entryOf)).toEqual({
      field: 'branchId',
      message: 'That Branch is not in the Division chosen.',
    });
  });

  it('refuses a retired entry as a new choice and keeps one already held', () => {
    expect(judgePlace(place('d1', 'old'), entryOf)?.message).toBe(
      'That Branch is retired.',
    );
    expect(
      judgePlace(place('d1', 'old'), entryOf, place('d1', 'old')),
    ).toBeNull();
  });
});
