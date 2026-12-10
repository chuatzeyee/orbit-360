import type { RaterGroupType } from '@orbit360/contract';
import {
  compareForGrouping,
  diffGrouping,
  generateGrouping,
  orderForGrouping,
  orderSessions,
  positionsOf,
  sessionSizes,
  type GroupableAssignment,
} from './grouping-rules';

let made = 0;
const assignment = (
  rateeName: string,
  raterGroupType: RaterGroupType,
  over: Partial<GroupableAssignment> = {},
): GroupableAssignment => ({
  id: rateeName.toLowerCase().replace(/\s/g, '-'),
  raterGroupType,
  rateeName,
  createdAt: new Date(Date.UTC(2026, 10, 26, 2, 0, (made += 1))),
  ...over,
});

describe('the sizes of one rater’s review sessions', () => {
  it.each([
    [0, []],
    [1, []],
    [2, [2]],
    [5, [5]],
    [6, [3, 3]],
    [7, [4, 3]],
    [10, [5, 5]],
    [11, [4, 4, 3]],
    [13, [5, 4, 4]],
    [23, [5, 5, 5, 4, 4]],
  ])('%i non-self assignments give %j', (count, sizes) => {
    expect(sessionSizes(count)).toEqual(sizes);
  });

  it('every size from 2 to 60 is the fewest of at most five, differing by at most one, the larger first', () => {
    for (let count = 2; count <= 60; count += 1) {
      const sizes = sessionSizes(count);

      expect(sizes.reduce((sum, size) => sum + size, 0)).toBe(count);
      expect(sizes).toHaveLength(Math.ceil(count / 5));
      expect(Math.max(...sizes)).toBeLessThanOrEqual(5);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
    }
  });
});

describe('the order of a rater’s assignments', () => {
  it('by rater group (manager, peer, direct report), then by the ratee’s name', () => {
    const ordered = orderForGrouping([
      assignment('Farah Irwin', 'DIRECT_REPORT'),
      assignment('Kumar Penhale', 'PEER'),
      assignment('Chet Wilder', 'MANAGER'),
      assignment('Imran Yardley', 'PEER'),
      assignment('Ben Thorne', 'MANAGER'),
    ]);

    expect(ordered.map((each) => each.rateeName)).toEqual([
      'Ben Thorne',
      'Chet Wilder',
      'Imran Yardley',
      'Kumar Penhale',
      'Farah Irwin',
    ]);
  });

  it('names that differ only in letter case fall to the time of creation', () => {
    const later = assignment('ben thorne', 'PEER', { id: 'a' });
    const earlier = assignment('Ben Thorne', 'PEER', {
      id: 'b',
      createdAt: new Date(later.createdAt.getTime() - 1000),
    });

    expect(compareForGrouping(earlier, later)).toBeLessThan(0);
    expect(orderForGrouping([later, earlier])).toEqual([earlier, later]);
  });

  it('the same name and the same time fall to the identifier, so that the order is total', () => {
    const createdAt = new Date('2026-11-26T02:00:00Z');
    const first = assignment('Ben Thorne', 'PEER', { id: 'a', createdAt });
    const second = assignment('Ben Thorne', 'PEER', { id: 'b', createdAt });

    expect(orderForGrouping([second, first])).toEqual([first, second]);
    expect(compareForGrouping(first, first)).toBe(0);
  });

  it('a self-assessment passed in is in no run', () => {
    const grouping = generateGrouping([
      assignment('Aisha Redfern', 'SELF'),
      assignment('Ben Thorne', 'MANAGER'),
      assignment('Chet Wilder', 'MANAGER'),
    ]);

    expect(grouping).toEqual([['ben-thorne', 'chet-wilder']]);
  });
});

describe('generation: consecutive runs of that order', () => {
  const seven = [
    assignment('Farah Irwin', 'DIRECT_REPORT'),
    assignment('Jodie Orme', 'PEER'),
    assignment('Gita Ross', 'MANAGER'),
    assignment('Imran Yardley', 'PEER'),
    assignment('Harlan Zeller', 'MANAGER'),
    assignment('Kumar Penhale', 'PEER'),
    assignment('Devi Norwood', 'PEER'),
  ];

  it('seven assignments give the two he manages with two peers, then two peers and his manager', () => {
    expect(generateGrouping(seven)).toEqual([
      ['gita-ross', 'harlan-zeller', 'devi-norwood', 'imran-yardley'],
      ['jodie-orme', 'kumar-penhale', 'farah-irwin'],
    ]);
  });

  it('one non-self assignment, or none, gives no review session', () => {
    expect(generateGrouping([assignment('Ben Thorne', 'PEER')])).toEqual([]);
    expect(generateGrouping([])).toEqual([]);
  });

  it('generating again from the same assignments, in any order given, gives the same grouping', () => {
    expect(generateGrouping([...seven].reverse())).toEqual(
      generateGrouping(seven),
    );
  });

  it('the members of a review session take positions 1 to 5 in the same order', () => {
    expect(positionsOf(seven.slice(0, 4))).toEqual([
      'gita-ross',
      'imran-yardley',
      'jodie-orme',
      'farah-irwin',
    ]);
  });

  it('one rater’s review sessions are listed by each one’s first member', () => {
    const sessions = orderSessions([
      [seven[0], seven[5]],
      [seven[1], seven[2]],
      [],
    ]);

    expect(sessions.map((members) => members[0].rateeName)).toEqual([
      'Gita Ross',
      'Kumar Penhale',
    ]);
  });
});

describe('what a change to a grouping keeps, removes and makes', () => {
  const stored = (id: string, ...assignmentIds: string[]) => ({
    id,
    members: assignmentIds.map((assignmentId, index) => ({
      assignmentId,
      position: index + 1,
    })),
  });

  it('a grouping compared with itself keeps everything', () => {
    const current = [stored('s1', 'a', 'b', 'c'), stored('s2', 'd', 'e')];

    expect(
      diffGrouping(current, [
        ['a', 'b', 'c'],
        ['d', 'e'],
      ]),
    ).toEqual({ kept: current, removed: [], created: [] });
  });

  it('a session of five that becomes two of three is removed, and two are made', () => {
    const current = [stored('s1', 'a', 'b', 'c', 'd', 'e')];

    expect(
      diffGrouping(current, [
        ['a', 'b', 'c'],
        ['d', 'e', 'f'],
      ]),
    ).toEqual({
      kept: [],
      removed: current,
      created: [
        ['a', 'b', 'c'],
        ['d', 'e', 'f'],
      ],
    });
  });

  it('the same members in other positions are not the same review session', () => {
    const current = [stored('s1', 'a', 'b')];

    expect(diffGrouping(current, [['b', 'a']])).toEqual({
      kept: [],
      removed: current,
      created: [['b', 'a']],
    });
  });

  it('a session whose member has gone, leaving a gap in its positions, is made anew', () => {
    const current = [
      {
        id: 's1',
        members: [
          { assignmentId: 'a', position: 1 },
          { assignmentId: 'c', position: 3 },
        ],
      },
    ];

    expect(diffGrouping(current, [['a', 'c']])).toEqual({
      kept: [],
      removed: current,
      created: [['a', 'c']],
    });
  });

  it('a grouping with no target removes every session', () => {
    const current = [stored('s1', 'a', 'b')];

    expect(diffGrouping(current, [])).toEqual({
      kept: [],
      removed: current,
      created: [],
    });
  });
});
