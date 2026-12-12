import type { RaterGroupType } from '@orbit360/contract';
import { expectShape } from '../../test/expect-shape';
import {
  ASSIGNMENT_SELECT,
  CYCLE_RATEE_SELECT,
  toCycleAssignmentSummary,
  toCycleRateeSummary,
} from './assignment.mapper';
import type { GroupInUse } from './cycle-configuration';
import {
  PERSON_REF_SELECT,
  toDirectoryPersonRef,
  toPersonRef,
} from './person-ref';
import {
  assignmentRow,
  NAME_LEVEL_ID,
  NAME_UNIT_ID,
  nameUnitRow,
  id,
  personRow,
  rateeRow,
} from './testing/rows';
import {
  CYCLE_ASSIGNMENT_SUMMARY,
  CYCLE_RATEE_SUMMARY,
  DIRECTORY_PERSON_REF,
  PERSON_REF,
} from './testing/shapes';

const GROUPS: GroupInUse[] = [
  { raterGroupType: 'DIRECT_REPORT', minimum: 3 },
  { raterGroupType: 'SELF', minimum: null },
  { raterGroupType: 'PEER', minimum: 3 },
  { raterGroupType: 'MANAGER', minimum: null },
];

describe('how a person is named', () => {
  it('for the record: the identifier and the display name alone', () => {
    const ref = toPersonRef({
      ...personRow('farah'),
      email: 'f@x.test',
    } as never);

    expectShape(ref, PERSON_REF);
  });

  it('to an administrator: also the username, the entry beside a name and whether the account is active', () => {
    const ref = toDirectoryPersonRef(
      personRow('kumar', { isActive: false, unit: null }),
    );

    expectShape(ref, DIRECTORY_PERSON_REF);
    expect(ref).toMatchObject({
      username: 'kumar',
      unit: null,
      isActive: false,
    });
  });

  it('the entry beside a name is an entry of the organisation list, a retired one marked so', () => {
    const ref = toDirectoryPersonRef(
      personRow('kumar', {
        unit: { ...nameUnitRow(), isActive: false },
      }),
    );

    expectShape(ref, DIRECTORY_PERSON_REF);
    expect(ref.unit).toEqual({
      id: NAME_UNIT_ID,
      name: 'Delivery',
      code: 'DELIVERY',
      isActive: false,
      levelId: NAME_LEVEL_ID,
    });
  });

  it('an entry whose identifier is not well formed is a fault', () => {
    expect(() =>
      toDirectoryPersonRef(
        personRow('kumar', { unit: { ...nameUnitRow(), id: 'DELIVERY' } }),
      ),
    ).toThrow('org_units.id');
  });

  it('an identifier that is not well formed is a fault', () => {
    expect(() => toPersonRef(personRow('farah', { id: 'FARAH' }))).toThrow(
      'users.id',
    );
  });

  it('the selection names five fields of a person and nothing else of their account, and of the entry beside the name only what names it', () => {
    expect(Object.keys(PERSON_REF_SELECT)).toEqual([
      'id',
      'displayName',
      'username',
      'unit',
      'isActive',
    ]);
    expect(PERSON_REF_SELECT.unit).toEqual({
      select: {
        id: true,
        name: true,
        code: true,
        isActive: true,
        levelId: true,
      },
    });
  });
});

describe('one row of a cycle’s assignment list', () => {
  it('has exactly the keys of CycleAssignmentSummary, naming both people', () => {
    const summary = toCycleAssignmentSummary({
      ...assignmentRow('imran', 'PEER', 'aisha', { status: 'IN_PROGRESS' }),
      // What the selection never names must not come out.
      submittedAt: new Date(),
      saveCounter: 4,
    } as never);

    expectShape(summary, CYCLE_ASSIGNMENT_SUMMARY);
    expect(summary).toMatchObject({
      rater: { displayName: 'Imran Yardley' },
      ratee: { displayName: 'Aisha Redfern' },
      raterGroupType: 'PEER',
      status: 'IN_PROGRESS',
      reviewSessionId: null,
    });
  });

  it('carries the review session the assignment is a member of', () => {
    expect(
      toCycleAssignmentSummary(
        assignmentRow('aisha', 'MANAGER', 'ben', { reviewSessionId: id(7000) }),
      ).reviewSessionId,
    ).toBe(id(7000));
  });

  it.each([
    ['status', { status: 'DONE' }, 'assignments.status'],
    [
      'rater group',
      { raterGroupType: 'FRIEND' },
      'assignments.rater_group_type',
    ],
  ])(
    'a %s outside its set is a fault that names the column and no record',
    (_what, over, field) => {
      const row = assignmentRow('imran', 'PEER', 'aisha', over);

      expect(() => toCycleAssignmentSummary(row)).toThrow(field);
      expect(() => toCycleAssignmentSummary(row)).not.toThrow(row.id);
    },
  );

  it('the selections name the status and nothing else of a rater’s work', () => {
    expect(JSON.stringify([ASSIGNMENT_SELECT, CYCLE_RATEE_SELECT])).not.toMatch(
      /submittedAt|saveCounter|responses|sessionPosition|email/,
    );
  });
});

describe('one row of the ratee list', () => {
  it('Aisha: 1, 1, 3 and 4 with nothing marked, in the fixed order', () => {
    const summary = toCycleRateeSummary(
      rateeRow('aisha', 'farah'),
      GROUPS,
      new Map<RaterGroupType, number>([
        ['SELF', 1],
        ['MANAGER', 1],
        ['PEER', 3],
        ['DIRECT_REPORT', 4],
      ]),
    );

    expectShape(summary, CYCLE_RATEE_SUMMARY);
    expect(summary).toMatchObject({
      ratee: { displayName: 'Aisha Redfern' },
      manager: { displayName: 'Farah Irwin' },
      assignmentCount: 9,
    });
    expect(Object.keys(summary.manager ?? {})).toEqual(['id', 'displayName']);
    expect(summary.groups).toEqual([
      { raterGroupType: 'SELF', assignedCount: 1, cannotReachMinimum: false },
      {
        raterGroupType: 'MANAGER',
        assignedCount: 1,
        cannotReachMinimum: false,
      },
      { raterGroupType: 'PEER', assignedCount: 3, cannotReachMinimum: false },
      {
        raterGroupType: 'DIRECT_REPORT',
        assignedCount: 4,
        cannotReachMinimum: false,
      },
    ]);
  });

  it('Ben: two direct reports are marked as too few ever to be shown, and no peer is nobody, not a fault', () => {
    const summary = toCycleRateeSummary(
      rateeRow('ben', 'aisha'),
      GROUPS,
      new Map<RaterGroupType, number>([
        ['SELF', 1],
        ['MANAGER', 1],
        ['DIRECT_REPORT', 2],
      ]),
    );

    expect(summary.groups[2]).toEqual({
      raterGroupType: 'PEER',
      assignedCount: 0,
      cannotReachMinimum: false,
    });
    expect(summary.groups[3]).toEqual({
      raterGroupType: 'DIRECT_REPORT',
      assignedCount: 2,
      cannotReachMinimum: true,
    });
    expect(summary.assignmentCount).toBe(4);
  });

  it('a ratee with no recorded manager has none', () => {
    expect(
      toCycleRateeSummary(rateeRow('farah'), GROUPS, new Map()).manager,
    ).toBeNull();
  });
});
