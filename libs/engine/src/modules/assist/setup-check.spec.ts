import { SETUP_LIMITS, setupCheck, type SetupInput } from './setup-check';

const person = (n: number) => ({ id: `p${n}`, name: `Person ${n}` });
const GROUPS: SetupInput['groups'] = [
  { type: 'SELF', isAnonymous: false, minimum: null, label: 'Self' },
  { type: 'MANAGER', isAnonymous: false, minimum: null, label: 'Manager' },
  { type: 'PEER', isAnonymous: true, minimum: 3, label: 'Peers' },
];

function input(given: Partial<SetupInput>): SetupInput {
  return {
    groups: GROUPS,
    reviewees: [{ ...person(1), managerId: 'p2' }],
    assignments: [],
    notSignedIn: 0,
    days: 14,
    overlaps: [],
    ...given,
  };
}

const complete = (peers: number) => [
  { reviewer: person(1), reviewee: person(1), group: 'SELF' as const },
  { reviewer: person(2), reviewee: person(1), group: 'MANAGER' as const },
  ...Array.from({ length: peers }, (_, at) => ({
    reviewer: person(10 + at),
    reviewee: person(1),
    group: 'PEER' as const,
  })),
];

const labels = (given: Partial<SetupInput>) =>
  setupCheck(input(given)).map(({ label }) => label);

describe('the setup check', () => {
  it('finds nothing in a cycle set up well', () => {
    expect(labels({ assignments: complete(4) })).toEqual([]);
  });

  it('names a group that cannot reach its minimum, one at it, and neither with nobody asked', () => {
    expect(labels({ assignments: complete(2) })).toEqual([
      'Peers of Person 1: 2 asked, minimum 3',
    ]);
    expect(labels({ assignments: complete(3) })).toEqual([
      'Peers of Person 1: 3 asked, all must answer',
    ]);
    expect(labels({ assignments: complete(0) })).toEqual([]);
  });

  it('names a reviewer above the load and not at it', () => {
    const reviews = (count: number) =>
      Array.from({ length: count }, (_, at) => ({
        reviewer: person(99),
        reviewee: person(100 + at),
        group: 'PEER' as const,
      }));
    const check = (count: number) =>
      setupCheck(input({ reviewees: [], assignments: reviews(count) }));
    expect(check(SETUP_LIMITS.heavyLoad)).toEqual([]);
    expect(check(SETUP_LIMITS.heavyLoad + 1)).toEqual([
      { code: 'HEAVY_LOAD', label: 'Person 99 reviews 9 people' },
    ]);
  });

  it('lists a reviewer above the higher load first', () => {
    const many = Array.from({ length: SETUP_LIMITS.veryHeavyLoad + 1 }, (_, at) => ({
      reviewer: person(99),
      reviewee: person(100 + at),
      group: 'PEER' as const,
    }));
    const found = setupCheck(input({ assignments: [...complete(2), ...many] }));
    expect(found.map(({ code }) => code)).toEqual(['HEAVY_LOAD', 'CANNOT_REACH']);
    const fewer = setupCheck(
      input({ assignments: [...complete(2), ...many.slice(1)] }),
    );
    expect(fewer.map(({ code }) => code)).toEqual(['CANNOT_REACH', 'HEAVY_LOAD']);
  });

  it('names a recorded manager assigned as a peer', () => {
    expect(
      labels({
        assignments: [
          ...complete(4),
          { reviewer: person(2), reviewee: person(1), group: 'PEER' },
        ],
      }),
    ).toEqual(['Person 2 is a peer of Person 1']);
  });

  it('names a reviewee without a self or a manager review, only where the cycle uses the group', () => {
    const peersOnly = complete(4).filter(({ group }) => group === 'PEER');
    expect(labels({ assignments: peersOnly })).toEqual([
      'Person 1 has no self review',
      'Person 1 has no manager review',
    ]);
    expect(
      labels({ groups: GROUPS.slice(2), assignments: peersOnly }),
    ).toEqual([]);
  });

  it('counts reviewers who have not signed in', () => {
    expect(labels({ assignments: complete(4), notSignedIn: 1 })).toEqual([
      '1 reviewer has not signed in',
    ]);
    expect(labels({ assignments: complete(4), notSignedIn: 3 })).toEqual([
      '3 reviewers have not signed in',
    ]);
  });

  it('calls a window short below five days and not at five', () => {
    expect(labels({ assignments: complete(4), days: SETUP_LIMITS.shortWindowDays })).toEqual([]);
    expect(labels({ assignments: complete(4), days: 4 })).toEqual(['Open for 4 days']);
    expect(labels({ assignments: complete(4), days: 1 })).toEqual(['Open for 1 day']);
    expect(labels({ assignments: complete(4), days: null })).toEqual([]);
  });

  it('shows the overlaps the server found', () => {
    expect(
      labels({
        assignments: complete(4),
        overlaps: [{ name: 'Person 1', cycle: 'Spring review' }],
      }),
    ).toEqual(['Person 1 is also in Spring review']);
  });

  it('writes label lines: no full stop at the end', () => {
    for (const label of labels({ assignments: complete(2), days: 2, notSignedIn: 2 })) {
      expect(label).not.toMatch(/\.$/);
    }
  });
});
