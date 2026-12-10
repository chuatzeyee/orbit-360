import type { RaterGroupType } from '@orbit360/contract';
import {
  byPair,
  judge,
  recordedRelationship,
  stillValid,
  type CycleFactsForRules,
  type ExistingAssignment,
} from './assignment-rules';
import { people, type PersonName } from './testing/people';

const ALL: RaterGroupType[] = ['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'];

const facts = (over: Partial<CycleFactsForRules> = {}): CycleFactsForRules => ({
  groupsInUse: new Set(ALL),
  rateeIds: new Set(['aisha']),
  people: people(),
  existing: new Map(),
  ...over,
});

const candidate = (
  raterId: PersonName | 'nobody',
  raterGroupType: RaterGroupType,
  rateeId: PersonName | 'nobody' = 'aisha',
) => ({ raterId, rateeId, raterGroupType });

const existing = (
  raterId: PersonName,
  raterGroupType: RaterGroupType,
  rateeId: PersonName = 'aisha',
): ExistingAssignment => ({
  id: `${raterId}-on-${rateeId}`,
  raterId,
  rateeId,
  raterGroupType,
});

describe('the rules of a valid assignment', () => {
  it('Imran may be added as a peer of Aisha', () => {
    expect(judge(candidate('imran', 'PEER'), facts())).toEqual([]);
  });

  it.each([
    ['Aisha on herself', candidate('aisha', 'SELF')],
    ['Farah, her manager', candidate('farah', 'MANAGER')],
    ['Ben, who reports to her', candidate('ben', 'DIRECT_REPORT')],
  ])('%s satisfies every point', (_who, assignment) => {
    expect(judge(assignment, facts())).toEqual([]);
  });

  it('a pair that already has an assignment, in whatever group, is already assigned', () => {
    const held = byPair([existing('imran', 'PEER')]);

    expect(
      judge(candidate('imran', 'PEER'), facts({ existing: held })),
    ).toEqual(['ALREADY_ASSIGNED']);
    expect(
      judge(
        candidate('farah', 'MANAGER'),
        facts({
          existing: byPair([existing('farah', 'PEER')]),
        }),
      ),
    ).toEqual(['ALREADY_ASSIGNED']);
  });

  it('the same two people the other way round are another pair', () => {
    const held = byPair([existing('aisha', 'MANAGER', 'ben')]);

    expect(
      judge(candidate('ben', 'DIRECT_REPORT'), facts({ existing: held })),
    ).toEqual([]);
  });

  it('a person cannot be their own peer', () => {
    expect(judge(candidate('aisha', 'PEER'), facts())).toEqual([
      'SELF_RULE_BROKEN',
    ]);
  });

  it('her manager and her direct report are not her peers', () => {
    expect(judge(candidate('farah', 'PEER'), facts())).toEqual([
      'RELATIONSHIP_NOT_HELD',
    ]);
    expect(judge(candidate('ben', 'PEER'), facts())).toEqual([
      'RELATIONSHIP_NOT_HELD',
    ]);
  });

  it('a deactivated rater, a deactivated ratee and a person who does not exist are not available', () => {
    expect(
      judge(
        candidate('kumar', 'PEER'),
        facts({
          people: people({ kumar: { isActive: false } }),
        }),
      ),
    ).toEqual(['PERSON_NOT_AVAILABLE']);
    expect(
      judge(
        candidate('imran', 'PEER'),
        facts({
          people: people({ aisha: { isActive: false } }),
        }),
      ),
    ).toEqual(['PERSON_NOT_AVAILABLE']);
    expect(judge(candidate('nobody', 'PEER'), facts())).toEqual([
      'PERSON_NOT_AVAILABLE',
    ]);
  });

  it('a group the cycle does not use is not in use', () => {
    expect(
      judge(
        candidate('imran', 'PEER'),
        facts({
          groupsInUse: new Set<RaterGroupType>(['SELF', 'MANAGER']),
        }),
      ),
    ).toEqual(['GROUP_NOT_IN_USE']);
  });

  it('a ratee who is not on the list is not in the cycle', () => {
    expect(judge(candidate('imran', 'PEER', 'jiaHui'), facts())).toEqual([
      'RATEE_NOT_IN_CYCLE',
    ]);
  });

  it('self by another person; manager by someone who is not; direct report by someone who does not report', () => {
    expect(judge(candidate('imran', 'SELF'), facts())).toEqual([
      'SELF_RULE_BROKEN',
    ]);
    expect(judge(candidate('imran', 'MANAGER'), facts())).toEqual([
      'RELATIONSHIP_NOT_HELD',
    ]);
    expect(judge(candidate('imran', 'DIRECT_REPORT'), facts())).toEqual([
      'RELATIONSHIP_NOT_HELD',
    ]);
    expect(judge(candidate('farah', 'DIRECT_REPORT'), facts())).toEqual([
      'RELATIONSHIP_NOT_HELD',
    ]);
  });

  it('several points broken at once come out in the order of the route, the relationship before the duplicate', () => {
    expect(
      judge(candidate('farah', 'PEER', 'aisha'), {
        groupsInUse: new Set<RaterGroupType>(['SELF']),
        rateeIds: new Set(),
        people: people({ farah: { isActive: false } }),
        existing: byPair([existing('farah', 'MANAGER')]),
      }),
    ).toEqual([
      'PERSON_NOT_AVAILABLE',
      'GROUP_NOT_IN_USE',
      'RATEE_NOT_IN_CYCLE',
      'RELATIONSHIP_NOT_HELD',
      'ALREADY_ASSIGNED',
    ]);
    expect(
      judge(
        candidate('aisha', 'MANAGER'),
        facts({
          existing: byPair([existing('aisha', 'SELF')]),
        }),
      ),
    ).toEqual([
      'SELF_RULE_BROKEN',
      'RELATIONSHIP_NOT_HELD',
      'ALREADY_ASSIGNED',
    ]);
  });
});

describe('what the reporting line records between two people', () => {
  it('MANAGER where the rater is the ratee’s manager, DIRECT_REPORT where the ratee is the rater’s, null otherwise', () => {
    expect(recordedRelationship('farah', 'aisha', people())).toBe('MANAGER');
    expect(recordedRelationship('ben', 'aisha', people())).toBe(
      'DIRECT_REPORT',
    );
    expect(recordedRelationship('imran', 'aisha', people())).toBeNull();
    expect(recordedRelationship('nobody', 'aisha', people())).toBeNull();
  });
});

describe('an assignment that exists, judged again', () => {
  it('still satisfies the rules while nothing outside the cycle has changed', () => {
    expect(stillValid(existing('imran', 'PEER'), people())).toEqual([]);
    expect(stillValid(existing('aisha', 'SELF'), people())).toEqual([]);
    expect(stillValid(existing('farah', 'MANAGER'), people())).toEqual([]);
  });

  it('a deactivated rater', () => {
    expect(
      stillValid(
        existing('kumar', 'PEER'),
        people({ kumar: { isActive: false } }),
      ),
    ).toEqual(['RATER_DEACTIVATED']);
  });

  it('a deactivated ratee', () => {
    expect(
      stillValid(
        existing('imran', 'PEER'),
        people({ aisha: { isActive: false } }),
      ),
    ).toEqual(['RATEE_DEACTIVATED']);
  });

  it('a relationship that no longer holds', () => {
    expect(
      stillValid(
        existing('chen', 'DIRECT_REPORT'),
        people({ chen: { managerId: 'farah' } }),
      ),
    ).toEqual(['RELATIONSHIP_NOT_HELD']);
  });

  it('a peer who now reports to the ratee', () => {
    expect(
      stillValid(
        existing('imran', 'PEER'),
        people({ imran: { managerId: 'aisha' } }),
      ),
    ).toEqual(['RELATIONSHIP_NOT_HELD']);
  });

  it('every reason that applies, together', () => {
    expect(
      stillValid(
        existing('chen', 'DIRECT_REPORT'),
        people({
          chen: { isActive: false, managerId: 'farah' },
          aisha: { isActive: false },
        }),
      ),
    ).toEqual([
      'RATER_DEACTIVATED',
      'RATEE_DEACTIVATED',
      'RELATIONSHIP_NOT_HELD',
    ]);
  });
});
