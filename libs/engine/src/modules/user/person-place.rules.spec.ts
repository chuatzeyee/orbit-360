import {
  judgePlace,
  nameUnitOf,
  pathOf,
  treeOf,
  type PlaceEntry,
} from './person-place.rules';

const entry = (
  id: string,
  levelId: string,
  parentId: string | null,
  isActive = true,
): PlaceEntry => ({ id, levelId, parentId, isActive, name: id, code: id });

// Three levels: top, middle, last.
const LIST = [
  entry('d1', 'top', null),
  entry('d2', 'top', null),
  entry('b1', 'middle', 'd1'),
  entry('b2', 'middle', 'd2'),
  entry('u1', 'last', 'b1'),
  entry('old', 'middle', 'd1', false),
];
const entryOf = (id: string) => LIST.find((each) => each.id === id);

describe("a person's place in the organisation", () => {
  it('accepts no place, and an entry of any level', () => {
    expect(judgePlace(null, entryOf)).toBeNull();
    expect(judgePlace('d1', entryOf)).toBeNull();
    expect(judgePlace('b2', entryOf)).toBeNull();
    expect(judgePlace('u1', entryOf)).toBeNull();
  });

  it('refuses an entry that is not in the list', () => {
    expect(judgePlace('nobody', entryOf)).toEqual({
      field: 'unitId',
      message: 'Choose an entry from the organisation list.',
    });
  });

  it('refuses a retired entry as a new choice, in the organisation’s word, and keeps one already held', () => {
    expect(
      judgePlace('old', entryOf, null, (levelId) =>
        levelId === 'middle' ? 'Lab' : 'other',
      ),
    ).toEqual({ field: 'unitId', message: 'That Lab is retired.' });
    expect(judgePlace('old', entryOf, 'd1')?.field).toBe('unitId');
    expect(judgePlace('old', entryOf, 'old')).toBeNull();
  });

  it('reads the path from the top down', () => {
    expect(pathOf(null, entryOf)).toEqual([]);
    expect(pathOf('gone', entryOf)).toEqual([]);
    expect(pathOf('d2', entryOf).map(({ id }) => id)).toEqual(['d2']);
    expect(pathOf('u1', entryOf).map(({ id }) => id)).toEqual([
      'd1',
      'b1',
      'u1',
    ]);
  });

  it('stops at six entries where the list goes round', () => {
    const round = [entry('a', 'x', 'b'), entry('b', 'x', 'a')];
    expect(
      pathOf('a', (id) => round.find((each) => each.id === id)),
    ).toHaveLength(6);
  });

  it('names the entry at the level the organisation writes beside a name', () => {
    expect(nameUnitOf('u1', entryOf, 'top')?.id).toBe('d1');
    expect(nameUnitOf('u1', entryOf, 'middle')?.id).toBe('b1');
    expect(nameUnitOf('u1', entryOf, 'last')?.id).toBe('u1');
    // Somebody above the level chosen is named by their own entry.
    expect(nameUnitOf('d2', entryOf, 'last')?.id).toBe('d2');
    expect(nameUnitOf('u1', entryOf, null)).toBeNull();
    expect(nameUnitOf(null, entryOf, 'top')).toBeNull();
  });

  it('finds an entry and everything below it', () => {
    expect([...treeOf('d1', LIST)].sort()).toEqual(['b1', 'd1', 'old', 'u1']);
    expect([...treeOf('u1', LIST)]).toEqual(['u1']);
  });
});
