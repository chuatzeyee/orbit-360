import type { RaterGroupType } from '@orbit360/contract';
import type { Candidate, ExistingAssignment } from './assignment-rules';
import { planGeneration, type GenerationInput } from './generation-plan';
import { people, type PersonName } from './testing/people';

const ALL: RaterGroupType[] = ['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'];

const input = (over: Partial<GenerationInput> = {}): GenerationInput => ({
  groupsInUse: new Set(ALL),
  rateeIds: ['aisha'],
  people: people(),
  existing: [],
  ...over,
});

const on = (
  raterId: PersonName,
  raterGroupType: RaterGroupType,
  rateeId: PersonName,
): Candidate => ({ raterId, rateeId, raterGroupType });

/** A plan's creations as assignments the cycle then holds. */
const held = (candidates: readonly Candidate[]): ExistingAssignment[] =>
  candidates.map((candidate) => ({
    ...candidate,
    id: `${candidate.raterId}-${candidate.raterGroupType}-${candidate.rateeId}`,
  }));

const sorted = (candidates: readonly Candidate[]) =>
  candidates
    .map(
      ({ raterId, raterGroupType, rateeId }) =>
        `${raterId} ${raterGroupType} ${rateeId}`,
    )
    .sort();

describe('the plan of a generation', () => {
  it('the six assignments of Aisha: herself, her manager, her four direct reports, and no peer', () => {
    const plan = planGeneration(input());

    expect(sorted(plan.toCreate)).toEqual([
      'aisha SELF aisha',
      'ben DIRECT_REPORT aisha',
      'chet DIRECT_REPORT aisha',
      'devi DIRECT_REPORT aisha',
      'ethan DIRECT_REPORT aisha',
      'farah MANAGER aisha',
    ]);
    expect(plan.toRemove).toEqual([]);
    expect(plan.groups).toEqual([
      {
        raterGroupType: 'SELF',
        addedCount: 1,
        removedCount: 0,
        unchangedCount: 0,
      },
      {
        raterGroupType: 'MANAGER',
        addedCount: 1,
        removedCount: 0,
        unchangedCount: 0,
      },
      {
        raterGroupType: 'PEER',
        addedCount: 0,
        removedCount: 0,
        unchangedCount: 0,
      },
      {
        raterGroupType: 'DIRECT_REPORT',
        addedCount: 4,
        removedCount: 0,
        unchangedCount: 0,
      },
    ]);
    expect(plan.rateesWithoutManagerCount).toBe(0);
    expect(plan.invalid).toEqual([]);
  });

  it('nobody who is not a ratee is asked about, and none of them has a self-assessment', () => {
    const { toCreate } = planGeneration(input());

    expect(new Set(toCreate.map((each) => each.rateeId))).toEqual(
      new Set(['aisha']),
    );
    expect(toCreate.filter((each) => each.raterGroupType === 'SELF')).toEqual([
      on('aisha', 'SELF', 'aisha'),
    ]);
  });

  it('a cycle that uses self and peer only gets exactly the self-assessment', () => {
    const plan = planGeneration(
      input({ groupsInUse: new Set<RaterGroupType>(['SELF', 'PEER']) }),
    );

    expect(plan.toCreate).toEqual([on('aisha', 'SELF', 'aisha')]);
    expect(plan.groups.map((group) => group.raterGroupType)).toEqual([
      'SELF',
      'PEER',
    ]);
  });

  it('a ratee with no recorded manager has no manager assignment, and is counted', () => {
    const plan = planGeneration(input({ rateeIds: ['farah'] }));

    expect(sorted(plan.toCreate)).toEqual([
      'aisha DIRECT_REPORT farah',
      'farah SELF farah',
    ]);
    expect(plan.rateesWithoutManagerCount).toBe(1);
  });

  it('a ratee with no recorded manager is not counted where the cycle does not use the manager group', () => {
    const plan = planGeneration(
      input({
        rateeIds: ['farah'],
        groupsInUse: new Set<RaterGroupType>(['SELF']),
      }),
    );

    expect(plan.rateesWithoutManagerCount).toBe(0);
  });

  it('no assignment has a deactivated manager or direct report as its rater', () => {
    const plan = planGeneration(
      input({
        rateeIds: ['ben'],
        people: people({
          aisha: { isActive: false },
          harlan: { isActive: false },
        }),
      }),
    );

    expect(sorted(plan.toCreate)).toEqual([
      'ben SELF ben',
      'gita DIRECT_REPORT ben',
    ]);
    // His manager is recorded and deactivated: that is not "no recorded manager".
    expect(plan.rateesWithoutManagerCount).toBe(0);
  });

  it('a deactivated ratee is asked about by nobody, and what was generated for them is removed', () => {
    const before = planGeneration(input());
    const plan = planGeneration(
      input({
        existing: held(before.toCreate),
        people: people({ aisha: { isActive: false } }),
      }),
    );

    expect(plan.toCreate).toEqual([]);
    expect(plan.toRemove).toHaveLength(6);
  });

  it('a second run with nothing changed adds nothing and removes nothing', () => {
    const first = planGeneration(input());
    const second = planGeneration(input({ existing: held(first.toCreate) }));

    expect(second.toCreate).toEqual([]);
    expect(second.toRemove).toEqual([]);
    expect(second.groups).toEqual([
      {
        raterGroupType: 'SELF',
        addedCount: 0,
        removedCount: 0,
        unchangedCount: 1,
      },
      {
        raterGroupType: 'MANAGER',
        addedCount: 0,
        removedCount: 0,
        unchangedCount: 1,
      },
      {
        raterGroupType: 'PEER',
        addedCount: 0,
        removedCount: 0,
        unchangedCount: 0,
      },
      {
        raterGroupType: 'DIRECT_REPORT',
        addedCount: 0,
        removedCount: 0,
        unchangedCount: 4,
      },
    ]);
  });

  it('a changed manager moves one assignment, a report who left loses theirs, and the peers are untouched', () => {
    const first = planGeneration(input({ rateeIds: ['ben'] }));
    const peers = held([
      on('imran', 'PEER', 'ben'),
      on('kumar', 'PEER', 'ben'),
    ]);

    const plan = planGeneration(
      input({
        rateeIds: ['ben'],
        existing: [...held(first.toCreate), ...peers],
        people: people({
          ben: { managerId: 'farah' },
          harlan: { managerId: null },
        }),
      }),
    );

    expect(sorted(plan.toRemove)).toEqual([
      'aisha MANAGER ben',
      'harlan DIRECT_REPORT ben',
    ]);
    expect(plan.toCreate).toEqual([on('farah', 'MANAGER', 'ben')]);
    expect(plan.groups).toEqual([
      {
        raterGroupType: 'SELF',
        addedCount: 0,
        removedCount: 0,
        unchangedCount: 1,
      },
      {
        raterGroupType: 'MANAGER',
        addedCount: 1,
        removedCount: 1,
        unchangedCount: 0,
      },
      {
        raterGroupType: 'PEER',
        addedCount: 0,
        removedCount: 0,
        unchangedCount: 2,
      },
      {
        raterGroupType: 'DIRECT_REPORT',
        addedCount: 0,
        removedCount: 1,
        unchangedCount: 1,
      },
    ]);
    expect(plan.invalid).toEqual([]);
  });

  it('a peer who now reports to the ratee stays, keeps the direct-report assignment from being made, and is reported', () => {
    const first = planGeneration(input());
    const [peer] = held([on('imran', 'PEER', 'aisha')]);

    const plan = planGeneration(
      input({
        existing: [...held(first.toCreate), peer],
        people: people({ imran: { managerId: 'aisha' } }),
      }),
    );

    expect(plan.toRemove).toEqual([]);
    expect(plan.toCreate).toEqual([]);
    expect(plan.invalid).toEqual([
      { assignment: peer, reasons: ['RELATIONSHIP_NOT_HELD'] },
    ]);
  });

  it('no peer is ever created, changed or removed, whatever has become of it', () => {
    const peers = held([
      on('kumar', 'PEER', 'aisha'),
      on('farah', 'PEER', 'aisha'),
    ]);

    const plan = planGeneration(
      input({
        existing: peers,
        people: people({ kumar: { isActive: false } }),
      }),
    );

    expect(plan.toRemove).toEqual([]);
    expect(plan.toCreate.some((each) => each.raterGroupType === 'PEER')).toBe(
      false,
    );
    // Farah is Aisha's manager: the pair is held by the peer assignment, so
    // no manager assignment is made, and both peers are reported.
    expect(sorted(plan.toCreate)).not.toContain('farah MANAGER aisha');
    expect(plan.invalid).toEqual([
      { assignment: peers[0], reasons: ['RATER_DEACTIVATED'] },
      { assignment: peers[1], reasons: ['RELATIONSHIP_NOT_HELD'] },
    ]);
  });

  it('a pair whose relationship turned round is removed in one group and created in the other', () => {
    // Aisha rated Ben as his manager; Aisha now reports to Ben.
    const [was] = held([on('aisha', 'MANAGER', 'ben')]);

    const plan = planGeneration(
      input({
        rateeIds: ['ben'],
        groupsInUse: new Set<RaterGroupType>(['MANAGER', 'DIRECT_REPORT']),
        existing: [was],
        people: people({
          ben: { managerId: null },
          aisha: { managerId: 'ben' },
          gita: { managerId: null },
          harlan: { managerId: null },
        }),
      }),
    );

    expect(plan.toRemove).toEqual([was]);
    expect(plan.toCreate).toEqual([on('aisha', 'DIRECT_REPORT', 'ben')]);
  });

  it('two ratees who are manager and report each rate the other, once', () => {
    const plan = planGeneration(input({ rateeIds: ['aisha', 'ben'] }));

    expect(sorted(plan.toCreate)).toContain('aisha MANAGER ben');
    expect(sorted(plan.toCreate)).toContain('ben DIRECT_REPORT aisha');
    expect(new Set(sorted(plan.toCreate)).size).toBe(plan.toCreate.length);
  });
});
