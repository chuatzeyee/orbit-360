import type { DateOnly, RaterGroupType } from '@orbit360/contract';
import { expectShape } from '../../test/expect-shape';
import { todayInProductTime } from './cycle-dates';
import {
  CYCLE_DETAIL_SELECT,
  CYCLE_SUMMARY_SELECT,
  toCycleDetail,
  toCycleReadiness,
  toCycleSummary,
  type CycleDetailCounts,
  type ReadinessFindings,
} from './cycle.mapper';
import { toCycleAssignmentSummary } from './assignment.mapper';
import { toDirectoryPersonRef } from './person-ref';
import {
  assignmentRow,
  cycleDetailRow,
  cycleSummaryRow,
  personRow,
} from './testing/rows';
import { CYCLE_DETAIL, CYCLE_READINESS, CYCLE_SUMMARY } from './testing/shapes';

const TODAY = '2026-12-01' as DateOnly;
const NO_ASSIGNMENTS = { assignmentCount: 0, submittedAssignmentCount: 0 };

const counts = (over: Partial<CycleDetailCounts> = {}): CycleDetailCounts => ({
  ...NO_ASSIGNMENTS,
  rateeCount: 0,
  rateesWithoutAssignmentsCount: 0,
  assignmentCountByGroup: new Map(),
  ...over,
});

describe('one row of the cycle list', () => {
  it('has exactly the keys of CycleSummary, each from its own column', () => {
    const summary = toCycleSummary(
      // A column the selection never names must not come out.
      { ...cycleSummaryRow(), description: 'not in the list' } as never,
      { assignmentCount: 124, submittedAssignmentCount: 88 },
      TODAY,
    );

    expectShape(summary, CYCLE_SUMMARY);
    expect(summary).toMatchObject({
      name: '2026 year-end review',
      surveyVersion: { title: 'Team 360', versionNumber: 2 },
      status: 'DRAFT',
      startDate: '2026-12-01',
      endDate: '2026-12-18',
      isPastEndDate: false,
      assignmentCount: 124,
      submittedAssignmentCount: 88,
      resultsStatus: null,
      resultsComputedAt: null,
      resultsReleased: false,
      createdAt: '2026-11-26T02:30:00.000Z',
    });
  });

  it('a closed cycle says where its results stand and whether they are released', () => {
    const summary = toCycleSummary(
      cycleSummaryRow({
        status: 'CLOSED',
        resultsStatus: 'COMPUTED',
        resultsComputedAt: new Date('2026-12-20T04:00:00.000Z'),
        resultsReleased: true,
      }),
      NO_ASSIGNMENTS,
      TODAY,
    );

    expect(summary).toMatchObject({
      resultsStatus: 'COMPUTED',
      resultsComputedAt: '2026-12-20T04:00:00.000Z',
      resultsReleased: true,
    });
  });

  it.each([
    ['2026-12-18T15:59:59Z', false],
    ['2026-12-18T16:00:00Z', true],
  ])(
    'an active cycle whose end date is 18 Dec 2026 is past it at %s: %s',
    (now, expected) => {
      const summary = toCycleSummary(
        cycleSummaryRow({ status: 'ACTIVE' }),
        NO_ASSIGNMENTS,
        todayInProductTime(new Date(now)),
      );

      expect(summary.isPastEndDate).toBe(expected);
    },
  );

  it.each(['DRAFT', 'CLOSED', 'ARCHIVED'])(
    'a %s cycle is never marked as past its end date',
    (status) => {
      const row = cycleSummaryRow({
        status,
        resultsStatus: status === 'DRAFT' ? null : 'NOT_COMPUTED',
      });

      expect(
        toCycleSummary(row, NO_ASSIGNMENTS, '2027-01-31' as DateOnly)
          .isPastEndDate,
      ).toBe(false);
    },
  );

  it.each([
    ['status', { status: 'OPEN' }, 'cycles.status'],
    [
      'state of results',
      { status: 'CLOSED', resultsStatus: 'DONE' },
      'cycles.results_status',
    ],
  ])(
    'a %s outside its set is a fault and is not sent',
    (_what, over, field) => {
      expect(() =>
        toCycleSummary(cycleSummaryRow(over), NO_ASSIGNMENTS, TODAY),
      ).toThrow(field);
    },
  );

  it('the selection names no column of an answer, of a rater’s work or of an account', () => {
    expect(
      JSON.stringify([CYCLE_SUMMARY_SELECT, CYCLE_DETAIL_SELECT]),
    ).not.toMatch(/submittedAt|saveCounter|responses|email|passwordHash|role/);
  });
});

describe('one cycle in full', () => {
  it('has exactly the keys of CycleDetail, with the people who acted named and nothing else of them', () => {
    const detail = toCycleDetail(
      cycleDetailRow({
        status: 'CLOSED',
        resultsStatus: 'COMPUTED',
        resultsComputedAt: new Date('2026-12-20T04:00:00.000Z'),
        resultsReleased: true,
        activatedAt: new Date('2026-12-01T01:30:00.000Z'),
        activatedBy: personRow('hana'),
        closedAt: new Date('2026-12-19T09:00:00.000Z'),
        closedBy: personRow('hana'),
        resultsReleaseChangedAt: new Date('2026-12-21T02:00:00.000Z'),
        resultsReleaseChangedBy: personRow('hana'),
      }),
      counts({
        assignmentCount: 13,
        submittedAssignmentCount: 9,
        rateeCount: 2,
        rateesWithoutAssignmentsCount: 1,
        assignmentCountByGroup: new Map<RaterGroupType, number>([
          ['PEER', 12],
          ['SELF', 1],
        ]),
      }),
      TODAY,
    );

    expectShape(detail, CYCLE_DETAIL);
    expect(detail).toMatchObject({
      description: 'The annual 360 review.',
      minimum: 3,
      rateeCount: 2,
      rateesWithoutAssignmentsCount: 1,
      assignmentCount: 13,
      submittedAssignmentCount: 9,
      createdBy: { displayName: 'Hana Lund' },
      activatedAt: '2026-12-01T01:30:00.000Z',
      closedAt: '2026-12-19T09:00:00.000Z',
      archivedBy: null,
      archivedAt: null,
      resultsReleaseChangedAt: '2026-12-21T02:00:00.000Z',
    });
    expect(Object.keys(detail.createdBy)).toEqual(['id', 'displayName']);
  });

  it('the rater groups come out in the fixed order, each with its nature, its minimum and its assignments', () => {
    const detail = toCycleDetail(
      cycleDetailRow({
        raterGroups: [
          { groupType: 'DIRECT_REPORT', isAnonymous: true, minResponses: 5 },
          { groupType: 'PEER', isAnonymous: true, minResponses: 5 },
          { groupType: 'SELF', isAnonymous: false, minResponses: null },
        ],
      }),
      counts({
        assignmentCountByGroup: new Map<RaterGroupType, number>([['PEER', 12]]),
      }),
      TODAY,
    );

    expect(detail.raterGroups).toEqual([
      {
        raterGroupType: 'SELF',
        isAnonymous: false,
        minimum: null,
        assignmentCount: 0,
      },
      {
        raterGroupType: 'PEER',
        isAnonymous: true,
        minimum: 5,
        assignmentCount: 12,
      },
      {
        raterGroupType: 'DIRECT_REPORT',
        isAnonymous: true,
        minimum: 5,
        assignmentCount: 0,
      },
    ]);
    expect(detail.minimum).toBe(5);
  });

  it('the minimum is null where the cycle uses no anonymous group', () => {
    const detail = toCycleDetail(
      cycleDetailRow({
        raterGroups: [
          { groupType: 'SELF', isAnonymous: false, minResponses: null },
          { groupType: 'MANAGER', isAnonymous: false, minResponses: null },
        ],
      }),
      counts(),
      TODAY,
    );

    expect(detail.minimum).toBeNull();
  });

  it('a rater group outside its set is a fault', () => {
    expect(() =>
      toCycleDetail(
        cycleDetailRow({
          raterGroups: [
            { groupType: 'COLLEAGUE', isAnonymous: true, minResponses: 3 },
          ],
        }),
        counts(),
        TODAY,
      ),
    ).toThrow('cycle_rater_groups.group_type');
  });
});

describe('the readiness check as the contract sends it', () => {
  const findings = (
    over: Partial<ReadinessFindings> = {},
  ): ReadinessFindings => ({
    assignmentCount: 7,
    raterCount: 6,
    rateeCount: 2,
    endDateHasPassed: false,
    isBeforeStartDate: false,
    invalidAssignments: [],
    smallGroups: [],
    rateesWithoutAssignments: [],
    isSurveyArchived: false,
    isSurveyVersionWithdrawn: false,
    ...over,
  });

  it('has exactly the keys of CycleReadiness, through every finding', () => {
    const readiness = toCycleReadiness(
      findings({
        invalidAssignments: [
          {
            assignment: toCycleAssignmentSummary(
              assignmentRow('kumar', 'PEER', 'aisha'),
            ),
            reasons: ['RATER_DEACTIVATED'],
          },
        ],
        smallGroups: [
          {
            ratee: toDirectoryPersonRef(personRow('ben')),
            raterGroupType: 'DIRECT_REPORT',
            assignedCount: 2,
            minimum: 3,
          },
        ],
        rateesWithoutAssignments: [toDirectoryPersonRef(personRow('chet'))],
      }),
    );

    expectShape(readiness, CYCLE_READINESS);
    expect(readiness).toMatchObject({
      canActivate: false,
      raterCount: 6,
      rateeCount: 2,
      assignmentCount: 7,
    });
  });

  it('can be activated when no blocker stands, whatever there is to confirm or to warn of', () => {
    expect(
      toCycleReadiness(
        findings({
          isBeforeStartDate: true,
          isSurveyArchived: true,
          isSurveyVersionWithdrawn: true,
          smallGroups: [
            {
              ratee: toDirectoryPersonRef(personRow('ben')),
              raterGroupType: 'PEER',
              assignedCount: 1,
              minimum: 3,
            },
          ],
        }),
      ).canActivate,
    ).toBe(true);
  });

  it.each([
    ['no assignment', { assignmentCount: 0 }, 'hasNoAssignments'],
    [
      'an end date that has passed',
      { endDateHasPassed: true },
      'endDateHasPassed',
    ],
  ] as const)('%s stops activation', (_what, over, blocker) => {
    const readiness = toCycleReadiness(findings(over));

    expect(readiness.canActivate).toBe(false);
    expect(readiness.blockers[blocker]).toBe(true);
  });
});
