import type {
  AddCycleRateesResult,
  AssignmentGenerationResult,
  CycleAssignmentSummary,
  CycleDetail,
  CycleRateeSummary,
  Page,
} from '@orbit360/contract';
import * as sample from '@orbit360/engine/sample';
import { CYCLES, PEOPLE, harness, type Harness } from '../testing/harness';

const { closed, active, draft } = CYCLES;
type Assignments = Page<CycleAssignmentSummary>;
const at = (rest: string, cycle = draft) => `/cycles/${cycle.id}${rest}`;
const id = (person: keyof typeof PEOPLE) => PEOPLE[person].id;

const add = (
  demo: Harness,
  rater: keyof typeof PEOPLE,
  ratee: keyof typeof PEOPLE,
  group: string,
) =>
  demo.post<CycleAssignmentSummary>(at('/assignments'), {
    raterId: id(rater),
    rateeId: id(ratee),
    raterGroupType: group,
  });

describe('the reviewees of a cycle', () => {
  it('lists them by name with their manager and the raters assigned in each group the cycle uses', () => {
    const { data } = harness()
      .as('priya')
      .get<Page<CycleRateeSummary>>(at('/ratees', active));
    expect(data.total).toBe(6);
    expect(data.items.map(({ ratee }) => ratee.displayName)).toEqual(
      [...data.items.map(({ ratee }) => ratee.displayName)].sort((a, b) =>
        a.localeCompare(b),
      ),
    );
    const helena = data.items.find(({ ratee }) => ratee.id === id('helena'));
    expect(helena).toMatchObject({
      ratee: { username: PEOPLE.helena.username, isActive: true },
      manager: null,
      assignmentCount: 6,
      groups: [
        { raterGroupType: 'SELF', assignedCount: 1, cannotReachMinimum: false },
        {
          raterGroupType: 'MANAGER',
          assignedCount: 0,
          cannotReachMinimum: false,
        },
        { raterGroupType: 'PEER', assignedCount: 3, cannotReachMinimum: false },
        {
          raterGroupType: 'DIRECT_REPORT',
          assignedCount: 2,
          cannotReachMinimum: true,
        },
      ],
    });
  });

  it('searches by name and refuses a parameter it does not take', () => {
    const demo = harness().as('priya');
    expect(
      demo.get<Page<CycleRateeSummary>>(at('/ratees?search=hel', active)).data
        .total,
    ).toBe(1);
    expect(demo.get(at('/ratees?status=ACTIVE', active)).status).toBe(400);
  });

  it('adds named people to a draft, counting those already on the list', () => {
    const demo = harness().as('priya');
    const { data } = demo.post<AddCycleRateesResult>(at('/ratees'), {
      userIds: [id('kofi'), id('bao')],
    });
    expect(data).toEqual({ addedCount: 1, alreadyOnListCount: 1 });
    expect(demo.get<CycleDetail>(at('')).data).toMatchObject({
      rateeCount: 3,
      rateesWithoutAssignmentsCount: 3,
      assignmentCount: 0,
    });
  });

  it('adds nobody where one person named does not exist or is deactivated', () => {
    const demo = harness().as('priya');
    demo.backend.store.apply((state) => {
      state.users = state.users.map((user) =>
        user.id === id('mei') ? { ...user, isActive: false } : user,
      );
    });
    const refused = demo.post(at('/ratees'), {
      userIds: [id('kofi'), id('mei'), draft.id],
    });
    expect(refused.status).toBe(400);
    expect(refused.error).toMatchObject({
      code: 'CYCLE_PERSON_NOT_AVAILABLE',
      details: { notFoundUserIds: [draft.id], deactivatedUserIds: [id('mei')] },
    });
    expect(demo.get<CycleDetail>(at('')).data.rateeCount).toBe(2);
    expect(demo.post(at('/ratees'), { userIds: [] }).status).toBe(400);
    expect(
      demo.post(at('/ratees'), { userIds: [id('kofi'), id('kofi')] }).status,
    ).toBe(400);
  });
});

describe('generating assignments from the reporting line', () => {
  it('makes the self and manager assignments of each reviewee, and no peer', () => {
    const demo = harness().as('priya');
    const { status, data } = demo.post<AssignmentGenerationResult>(
      at('/assignments/generate'),
    );
    expect(status).toBe(200);
    expect(data).toEqual({
      groups: [
        {
          raterGroupType: 'SELF',
          addedCount: 2,
          removedCount: 0,
          unchangedCount: 0,
        },
        {
          raterGroupType: 'MANAGER',
          addedCount: 2,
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
          addedCount: 0,
          removedCount: 0,
          unchangedCount: 0,
        },
      ],
      rateesWithoutManagerCount: 0,
      invalidAssignments: [],
    });
    const list = demo.get<Assignments>(at('/assignments')).data;
    expect(
      list.items.map((each) => [
        each.rater.displayName,
        each.ratee.displayName,
        each.raterGroupType,
        each.status,
      ]),
    ).toEqual([
      ['Bao Nguyen-Hart', 'Bao Nguyen-Hart', 'SELF', 'PENDING'],
      ['Priya Castellan', 'Bao Nguyen-Hart', 'MANAGER', 'PENDING'],
      ['Leila Farrow', 'Leila Farrow', 'SELF', 'PENDING'],
      ['Morgan Ellery', 'Leila Farrow', 'MANAGER', 'PENDING'],
    ]);
  });

  it('changes nothing when run again, and follows the reporting line when it has changed', () => {
    const demo = harness().as('priya');
    demo.post(at('/assignments/generate'));
    const again = demo.post<AssignmentGenerationResult>(
      at('/assignments/generate'),
    ).data;
    expect(again.groups.slice(0, 2)).toEqual([
      {
        raterGroupType: 'SELF',
        addedCount: 0,
        removedCount: 0,
        unchangedCount: 2,
      },
      {
        raterGroupType: 'MANAGER',
        addedCount: 0,
        removedCount: 0,
        unchangedCount: 2,
      },
    ]);
    demo.backend.store.apply((state) => {
      state.users = state.users.map((user) =>
        user.id === id('bao') ? { ...user, managerId: id('helena') } : user,
      );
    });
    const moved = demo.post<AssignmentGenerationResult>(
      at('/assignments/generate'),
    ).data;
    expect(moved.groups[1]).toEqual({
      raterGroupType: 'MANAGER',
      addedCount: 1,
      removedCount: 1,
      unchangedCount: 1,
    });
    const managers = demo.get<Assignments>(
      at('/assignments?raterGroupType=MANAGER'),
    ).data.items;
    expect(managers.map(({ rater }) => rater.displayName)).toEqual([
      'Helena Brook',
      'Morgan Ellery',
    ]);
  });

  it('refuses a draft with no reviewees', () => {
    const demo = harness().as('priya');
    const created = demo.post<CycleDetail>('/cycles', {
      name: 'Empty',
      surveyVersionId: sample.SAMPLE_SURVEY_VERSION_ID,
      startDate: '2026-12-15',
      endDate: '2027-01-15',
      raterGroups: ['SELF'],
    }).data;
    const refused = demo.post(`/cycles/${created.id}/assignments/generate`);
    expect(refused.status).toBe(409);
    expect(refused.error?.code).toBe('CYCLE_HAS_NO_RATEES');
  });
});

describe('adding and removing one assignment', () => {
  it('adds a peer the administrator chooses, shown with its status and nothing else of the rater’s work', () => {
    const demo = harness().as('priya');
    const { status, data } = add(demo, 'kofi', 'bao', 'PEER');
    expect(status).toBe(200);
    expect(Object.keys(data).sort()).toEqual([
      'id',
      'ratee',
      'rater',
      'raterGroupType',
      'reviewSessionId',
      'status',
    ]);
    expect(data).toMatchObject({
      rater: { id: id('kofi'), displayName: PEOPLE.kofi.displayName },
      ratee: { id: id('bao') },
      raterGroupType: 'PEER',
      status: 'PENDING',
      reviewSessionId: null,
    });
  });

  it('gathers a rater’s second colleague into a review session, and dissolves it when one is removed', () => {
    const demo = harness().as('priya');
    add(demo, 'kofi', 'bao', 'PEER');
    const second = add(demo, 'kofi', 'leila', 'PEER').data;
    expect(second.reviewSessionId).toEqual(expect.any(String));
    const mine = demo.get<Assignments>(at(`/assignments?raterId=${id('kofi')}`))
      .data.items;
    expect(new Set(mine.map(({ reviewSessionId }) => reviewSessionId))).toEqual(
      new Set([second.reviewSessionId]),
    );

    expect(demo.delete(at(`/assignments/${second.id}`)).status).toBe(200);
    const left = demo.get<Assignments>(at(`/assignments?raterId=${id('kofi')}`))
      .data.items;
    expect(left.map(({ reviewSessionId }) => reviewSessionId)).toEqual([null]);
    expect(
      demo.backend.store
        .read()
        .reviewSessions.filter(({ cycleId }) => cycleId === draft.id),
    ).toEqual([]);
  });

  it('refuses each breach of the rule with its own code', () => {
    const demo = harness().as('priya');
    demo.post(at('/assignments/generate'));
    expect(add(demo, 'kofi', 'mei', 'PEER').error?.code).toBe(
      'ASSIGNMENT_RATEE_NOT_IN_CYCLE',
    );
    expect(add(demo, 'kofi', 'bao', 'SELF').error?.code).toBe(
      'ASSIGNMENT_SELF_RULE_BROKEN',
    );
    expect(add(demo, 'kofi', 'bao', 'MANAGER').error).toMatchObject({
      code: 'ASSIGNMENT_RELATIONSHIP_NOT_HELD',
      details: { recordedRaterGroupType: null },
    });
    const existing = add(demo, 'priya', 'bao', 'MANAGER');
    expect(existing.status).toBe(409);
    expect(existing.error).toMatchObject({
      code: 'ASSIGNMENT_ALREADY_EXISTS',
      details: { assignmentId: expect.any(String), raterGroupType: 'MANAGER' },
    });
    expect(add(demo, 'kofi', 'bao', 'COLLEAGUE').status).toBe(400);
    expect(
      demo.post(at('/assignments'), {
        raterId: draft.id,
        rateeId: id('bao'),
        raterGroupType: 'PEER',
      }).error,
    ).toMatchObject({
      code: 'CYCLE_PERSON_NOT_AVAILABLE',
      details: { notFoundUserIds: [draft.id] },
    });
  });

  it('refuses a group the cycle does not use', () => {
    const demo = harness().as('priya');
    demo.backend.store.apply((state) => {
      state.cycles = state.cycles.map((cycle) =>
        cycle.id === draft.id
          ? {
              ...cycle,
              raterGroups: cycle.raterGroups.filter(
                ({ groupType }) => groupType !== 'PEER',
              ),
            }
          : cycle,
      );
    });
    expect(add(demo, 'kofi', 'bao', 'PEER').error?.code).toBe(
      'ASSIGNMENT_RATER_GROUP_NOT_IN_USE',
    );
  });

  it('does not find an assignment through another cycle’s address', () => {
    const demo = harness().as('priya');
    const other = closed.assignments[0].id;
    const refused = demo.delete(at(`/assignments/${other}`));
    expect(refused.status).toBe(404);
    expect(
      demo.backend.store.read().assignments.some((each) => each.id === other),
    ).toBe(true);
  });
});

describe('the assignments of a cycle', () => {
  it('lists them by reviewee, then group, then reviewer, a page at a time', () => {
    const { data } = harness()
      .as('priya')
      .get<Assignments>(at('/assignments', active));
    expect(data).toMatchObject({ total: 31, page: 1, pageSize: 20 });
    expect(data.items).toHaveLength(20);
    expect(
      data.items
        .slice(0, 2)
        .map((each) => [each.ratee.displayName, each.raterGroupType]),
    ).toEqual([
      [PEOPLE.aroha.displayName, 'SELF'],
      [PEOPLE.aroha.displayName, 'MANAGER'],
    ]);
  });

  it('filters by status, group, person and name', () => {
    const demo = harness().as('priya');
    const total = (query: string) =>
      demo.get<Assignments>(at(`/assignments?${query}`, active)).data.total;
    expect(total('status=SUBMITTED')).toBe(9);
    expect(total('raterGroupType=SELF')).toBe(6);
    expect(total(`raterId=${id('kofi')}`)).toBe(3);
    expect(total(`rateeId=${id('helena')}&status=PENDING`)).toBe(3);
    expect(total('search=helena')).toBe(7);
    expect(demo.get(at('/assignments?status=DONE', active)).status).toBe(400);
  });

  it('holds no time of saving or submitting, no counter and no answer', () => {
    const text = JSON.stringify(
      harness().as('priya').get(at('/assignments?pageSize=100', active)).data,
    );
    expect(text).not.toMatch(
      /submittedAt|saveCounter|savedAt|numericValue|textValue/,
    );
  });
});
