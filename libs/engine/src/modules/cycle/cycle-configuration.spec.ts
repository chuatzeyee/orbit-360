import {
  configure,
  inFixedOrder,
  type RaterGroupSetting,
} from './cycle-configuration';

const ALL = ['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'] as const;

const fieldsOf = (result: ReturnType<typeof configure>) =>
  result.ok ? [] : result.faults.map((fault) => fault.path);

const stored = (
  ...groups: Array<[RaterGroupSetting['groupType'], number | null]>
): RaterGroupSetting[] =>
  groups.map(([groupType, minResponses]) => ({
    groupType,
    isAnonymous: minResponses !== null,
    minResponses,
  }));

describe('the rater groups of a cycle and its one minimum', () => {
  it('all four groups with the minimum left out: anonymous groups take 3, identified groups none', () => {
    expect(configure({ raterGroups: ALL })).toEqual({
      ok: true,
      minimum: 3,
      removed: [],
      settings: [
        { groupType: 'SELF', isAnonymous: false, minResponses: null },
        { groupType: 'MANAGER', isAnonymous: false, minResponses: null },
        { groupType: 'PEER', isAnonymous: true, minResponses: 3 },
        { groupType: 'DIRECT_REPORT', isAnonymous: true, minResponses: 3 },
      ],
    });
  });

  it('a minimum of 5 is held by peer and by direct report, and by neither identified group', () => {
    const result = configure({ raterGroups: ALL, minimum: 5 });

    expect(result).toMatchObject({ ok: true, minimum: 5 });
    expect(
      result.ok && result.settings.map((each) => each.minResponses),
    ).toEqual([null, null, 5, 5]);
  });

  it('whatever order the request names them in, the groups are held in the fixed order', () => {
    const result = configure({ raterGroups: ['PEER', 'SELF'] });

    expect(result.ok && result.settings.map((each) => each.groupType)).toEqual([
      'SELF',
      'PEER',
    ]);
  });

  it.each([
    ['no group', []],
    ['a group named twice', ['SELF', 'PEER', 'SELF']],
    ['a group that does not exist', ['SELF', 'COLLEAGUE']],
    ['something that is not a list', 'SELF'],
    ['no list at all', undefined],
  ])('%s names raterGroups', (_case, raterGroups) => {
    expect(fieldsOf(configure({ raterGroups }))).toEqual(['raterGroups']);
  });

  it.each([2, 11, 3.5, '5', null])(
    'a minimum of %p names minimum',
    (minimum) => {
      expect(fieldsOf(configure({ raterGroups: ALL, minimum }))).toEqual([
        'minimum',
      ]);
    },
  );

  it.each([3, 10])('a minimum of %i is accepted', (minimum) => {
    expect(configure({ raterGroups: ALL, minimum })).toMatchObject({
      ok: true,
      minimum,
    });
  });

  it('a minimum for a cycle with no anonymous group names minimum: there is nowhere to hold it', () => {
    expect(
      fieldsOf(configure({ raterGroups: ['SELF', 'MANAGER'], minimum: 4 })),
    ).toEqual(['minimum']);
  });

  it('a cycle with no anonymous group holds no minimum', () => {
    expect(configure({ raterGroups: ['SELF', 'MANAGER'] })).toMatchObject({
      ok: true,
      minimum: null,
    });
  });

  it('both faults are reported together', () => {
    expect(fieldsOf(configure({ raterGroups: [], minimum: 2 }))).toEqual([
      'raterGroups',
      'minimum',
    ]);
  });
});

describe('a change to the groups of a draft', () => {
  it('groups left out of the request stay as they are stored, with their minimum', () => {
    expect(configure({}, stored(['SELF', null], ['PEER', 4]))).toEqual({
      ok: true,
      minimum: 4,
      removed: [],
      settings: [
        { groupType: 'SELF', isAnonymous: false, minResponses: null },
        { groupType: 'PEER', isAnonymous: true, minResponses: 4 },
      ],
    });
  });

  it('an anonymous group added later takes the value the other anonymous group has', () => {
    const result = configure(
      { raterGroups: ['SELF', 'PEER', 'DIRECT_REPORT'] },
      stored(['SELF', null], ['PEER', 4]),
    );

    expect(result).toMatchObject({ ok: true, minimum: 4 });
    expect(result.ok && result.settings[2]).toEqual({
      groupType: 'DIRECT_REPORT',
      isAnonymous: true,
      minResponses: 4,
    });
  });

  it('an anonymous group added to a cycle that had none takes 3', () => {
    expect(
      configure({ raterGroups: ['SELF', 'PEER'] }, stored(['SELF', null])),
    ).toMatchObject({ ok: true, minimum: 3 });
  });

  it('a minimum sent alone is written to every anonymous group the cycle uses', () => {
    const result = configure(
      { minimum: 6 },
      stored(['PEER', 3], ['DIRECT_REPORT', 3]),
    );

    expect(
      result.ok && result.settings.map((each) => each.minResponses),
    ).toEqual([6, 6]);
  });

  it('a group left out of the whole set is removed', () => {
    expect(
      configure(
        { raterGroups: ['SELF', 'MANAGER'] },
        stored(['SELF', null], ['MANAGER', null], ['PEER', 3]),
      ),
    ).toMatchObject({ ok: true, removed: ['PEER'], minimum: null });
  });

  it('a minimum is refused where the cycle would then use no anonymous group', () => {
    expect(
      fieldsOf(
        configure(
          { raterGroups: ['SELF'], minimum: 4 },
          stored(['SELF', null], ['PEER', 3]),
        ),
      ),
    ).toEqual(['minimum']);
  });
});

describe('the fixed order of the rater groups', () => {
  it('is self, manager, peer, direct report', () => {
    expect(
      inFixedOrder(
        [
          { raterGroupType: 'DIRECT_REPORT' },
          { raterGroupType: 'SELF' },
          { raterGroupType: 'PEER' },
          { raterGroupType: 'MANAGER' },
        ] as const,
        (each) => each.raterGroupType,
      ).map((each) => each.raterGroupType),
    ).toEqual(ALL);
  });
});
