import type {
  ActiveCycleHome,
  AdminHome,
  ClosedCycleHome,
} from '@orbit360/contract';
import { CYCLES, NOW, PEOPLE, harness, type Harness } from '../testing/harness';

const { closed, active, draft } = CYCLES;
const NOBODY = '99999999-0000-4000-8000-000000000001';

const withStatus = (status: string): number =>
  active.assignments.filter((each) => each.status === status).length;

const home = (demo: Harness, query = ''): AdminHome =>
  demo.get<AdminHome>(`/admin-home${query}`).data;

describe('the administrators’ home', () => {
  it('is for administrators only', () => {
    expect(harness().get('/admin-home').status).toBe(401);
    const refused = harness().as('helena').get('/admin-home');
    expect([refused.status, refused.error?.code]).toEqual([403, 'FORBIDDEN']);
    expect(harness().as('morgan').get('/admin-home').status).toBe(200);
  });

  it('says when it was read, counts the cycles by state and offers each one that is not archived', () => {
    const read = home(harness().as('priya'));
    expect(read.readAt).toBe(NOW.toISOString());
    expect(read.today).toBe('2026-12-10');
    expect(read.cycleCounts).toEqual({
      draftCount: 1,
      activeCount: 1,
      closedCount: 1,
      archivedCount: 0,
    });
    expect(read.cycleChoices).toEqual([
      { id: active.id, name: active.name, status: 'ACTIVE' },
      { id: draft.id, name: draft.name, status: 'DRAFT' },
      { id: closed.id, name: closed.name, status: 'CLOSED' },
    ]);
    expect(read.surveyVersionOnOffer).toBe(true);
    expect(read.archivedCycleNamed).toBeNull();
  });

  it('shows the active cycle unless another is named, with where it stands against the calendar', () => {
    const view = home(harness().as('priya')).view as ActiveCycleHome;
    expect(view.status).toBe('ACTIVE');
    expect(view.cycle).toEqual({
      id: active.id,
      name: 'Autumn feedback round',
      startDate: '2026-11-30',
      endDate: '2026-12-28',
    });
    expect(view).toMatchObject({
      lengthDays: 29,
      dayOfCycle: 11,
      daysLeft: 18,
      timeGonePercent: 38,
    });
  });

  it('folds every completion figure from the one list of assignments, so the parts add up', () => {
    const view = home(harness().as('priya')).view as ActiveCycleHome;
    const total = active.assignments.length;
    expect(view.completion).toMatchObject({
      totalCount: total,
      submittedCount: withStatus('SUBMITTED'),
      inProgressCount: withStatus('IN_PROGRESS'),
      notStartedCount: withStatus('PENDING'),
      outstandingCount: total - withStatus('SUBMITTED'),
    });
    expect(view.byRaterGroup.map((group) => group.raterGroupType)).toEqual([
      'SELF',
      'MANAGER',
      'PEER',
      'DIRECT_REPORT',
    ]);
    expect(
      view.byRaterGroup.reduce((sum, group) => sum + group.totalCount, 0),
    ).toBe(total);
    expect(
      view.ratersFinishedCount +
        view.ratersPartDoneCount +
        view.ratersNotStartedCount,
    ).toBe(view.raterCount);
    expect(view.rateeCount).toBe(active.ratees.length);
    expect(view.pace).toBe('A_LITTLE_BEHIND');
  });

  it('names who owes feedback by their addresses, each once and in order of name, and the few who have not started', () => {
    const view = home(harness().as('priya')).view as ActiveCycleHome;
    expect(view.owingCount).toBe(view.owingEmailAddresses.length);
    expect(new Set(view.owingEmailAddresses).size).toBe(view.owingCount);
    for (const address of view.owingEmailAddresses) {
      expect(address).toMatch(/@orbit360\.example$/);
    }
    expect(view.owingEmailAddresses[0]).toBe(PEOPLE.aroha.email);
    expect(view.notStarted.length).toBeLessThanOrEqual(6);
    expect(view.notStarted.length).toBe(Math.min(6, view.owingNotStartedCount));
    for (const row of view.notStarted) {
      expect(row.progress).toBe('NOT_STARTED');
      expect(row.submittedCount + row.inProgressCount).toBe(0);
    }
    const counts = view.notStarted.map((row) => row.assignmentCount);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
  });

  it('warns of the reports that would have a group left out, most groups first, four at most', () => {
    const { reportsAtRisk } = home(harness().as('priya'))
      .view as ActiveCycleHome;
    expect(reportsAtRisk.total).toBe(6);
    expect(reportsAtRisk.minimum).toBe(3);
    expect(reportsAtRisk.items).toHaveLength(4);
    expect(reportsAtRisk.items[0]).toEqual({
      ratee: expect.objectContaining({ id: PEOPLE.helena.id }),
      groups: [
        {
          raterGroupType: 'PEER',
          risk: 'AT_RISK',
          assignedCount: 3,
          submittedCount: 1,
          reachableCount: 3,
          minimum: 3,
        },
        {
          raterGroupType: 'DIRECT_REPORT',
          risk: 'TOO_FEW_ASKED',
          assignedCount: 2,
          submittedCount: 0,
          reachableCount: 2,
          minimum: 3,
        },
      ],
    });
    expect(reportsAtRisk.items.map(({ ratee }) => ratee.displayName)).toEqual([
      'Helena Brook',
      'Priya Castellan',
      'Aroha Parata',
      'Dmitri Volkov',
    ]);
  });

  it('leaves a deactivated person out of those who owe, and counts what they cannot now give', () => {
    const demo = harness().as('priya');
    const before = home(demo).view as ActiveCycleHome;
    demo.backend.store.apply((draft) => {
      draft.users = draft.users.map((user) =>
        user.id === PEOPLE.kofi.id ? { ...user, isActive: false } : user,
      );
    });
    const after = home(demo).view as ActiveCycleHome;
    expect(after.owingCount).toBe(before.owingCount - 1);
    expect(after.owingEmailAddresses).not.toContain(PEOPLE.kofi.email);
    expect(after.deactivatedOutstandingCount).toBe(2);
    expect(after.raterCount).toBe(before.raterCount);
  });

  it('shows a closed cycle as two counts of assignments and whether its results are released', () => {
    const view = home(harness().as('priya'), `?cycleId=${closed.id}`)
      .view as ClosedCycleHome;
    expect(view).toEqual({
      status: 'CLOSED',
      cycle: expect.objectContaining({ id: closed.id, name: closed.name }),
      closedAt: expect.any(String),
      totalCount: closed.assignments.length,
      submittedCount: closed.assignments.length - 1,
      resultsReleased: true,
    });
  });

  it('shows a draft cycle as its name and dates', () => {
    expect(home(harness().as('priya'), `?cycleId=${draft.id}`).view).toEqual({
      status: 'DRAFT',
      cycle: {
        id: draft.id,
        name: draft.name,
        startDate: '2027-01-09',
        endDate: '2027-02-06',
      },
    });
  });

  it('names an archived cycle that was asked for, and shows the first choice in its place', () => {
    const demo = harness().as('priya');
    demo.backend.store.apply((state) => {
      state.cycles = state.cycles.map((cycle) =>
        cycle.id === closed.id ? { ...cycle, status: 'ARCHIVED' } : cycle,
      );
    });
    const read = home(demo, `?cycleId=${closed.id}`);
    expect(read.archivedCycleNamed).toBe(closed.name);
    expect(read.view?.cycle.id).toBe(active.id);
    expect(read.cycleChoices.map(({ id }) => id)).toEqual([
      active.id,
      draft.id,
    ]);
    expect(read.cycleCounts.archivedCount).toBe(1);
  });

  it('shows no cycle where there is none', () => {
    const demo = harness().as('priya');
    demo.backend.store.apply((state) => {
      state.cycles = [];
    });
    const read = home(demo);
    expect(read.view).toBeNull();
    expect(read.cycleChoices).toEqual([]);
  });

  it('refuses a cycle that does not exist, a malformed identifier and a parameter it does not take', () => {
    const demo = harness().as('priya');
    const missing = demo.get(`/admin-home?cycleId=${NOBODY}`);
    expect([missing.status, missing.error?.code]).toEqual([404, 'NOT_FOUND']);
    const malformed = demo.get('/admin-home?cycleId=autumn');
    expect(malformed.status).toBe(400);
    expect(malformed.error?.details).toEqual({
      fields: [{ path: 'cycleId', message: expect.any(String) }],
    });
    expect(demo.get('/admin-home?page=2').error?.code).toBe(
      'VALIDATION_FAILED',
    );
  });
});
