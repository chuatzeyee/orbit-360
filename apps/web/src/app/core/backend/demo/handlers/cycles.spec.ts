import type { CycleSummary, Page } from '@orbit360/contract';
import { CYCLES, harness } from '../testing/harness';

const { closed, active, draft } = CYCLES;
type Cycles = Page<CycleSummary>;

describe('the list of cycles', () => {
  it('is for administrators only', () => {
    expect(harness().get('/cycles').status).toBe(401);
    expect(harness().as('tomasz').get('/cycles').error?.code).toBe('FORBIDDEN');
  });

  it('lists the cycles, most recently created first, each with its counts and where its results stand', () => {
    const { data } = harness().as('priya').get<Cycles>('/cycles');
    expect(data).toMatchObject({ total: 3, page: 1, pageSize: 20 });
    expect(data.items.map(({ name }) => name)).toEqual([
      draft.name,
      active.name,
      closed.name,
    ]);
    expect(data.items[2]).toEqual({
      id: closed.id,
      name: closed.name,
      surveyVersion: {
        id: expect.any(String),
        title: 'Working together',
        versionNumber: 1,
      },
      status: 'CLOSED',
      startDate: '2026-09-26',
      endDate: '2026-10-24',
      isPastEndDate: false,
      assignmentCount: closed.assignments.length,
      submittedAssignmentCount: closed.assignments.length - 1,
      resultsStatus: 'COMPUTED',
      resultsComputedAt: expect.any(String),
      resultsReleased: true,
      purpose: null,
      coach: true,
      deleteOn: '2028-10-26',
      createdAt: expect.any(String),
    });
    expect(data.items[1]).toMatchObject({
      status: 'ACTIVE',
      isPastEndDate: false,
      resultsStatus: null,
    });
  });

  it('filters by state, searches the name, sorts and pages', () => {
    const demo = harness().as('priya');
    const names = (query: string): string[] =>
      demo.get<Cycles>(`/cycles?${query}`).data.items.map(({ name }) => name);
    expect(names('status=CLOSED')).toEqual([closed.name]);
    expect(names('search=feedback&sort=name')).toEqual([
      active.name,
      closed.name,
    ]);
    expect(names('sort=startDate&direction=desc&pageSize=1')).toEqual([
      draft.name,
    ]);
    expect(demo.get<Cycles>('/cycles?page=2&pageSize=2').data).toMatchObject({
      total: 3,
      page: 2,
      items: [expect.objectContaining({ name: closed.name })],
    });
  });

  it('leaves archived cycles out unless they are asked for', () => {
    const demo = harness().as('priya');
    demo.backend.store.apply((state) => {
      state.cycles = state.cycles.map((cycle) =>
        cycle.id === closed.id ? { ...cycle, status: 'ARCHIVED' } : cycle,
      );
    });
    expect(demo.get<Cycles>('/cycles').data.total).toBe(2);
    expect(demo.get<Cycles>('/cycles?includeArchived=true').data.total).toBe(3);
    expect(demo.get<Cycles>('/cycles?status=ARCHIVED').data.total).toBe(1);
  });

  it('marks an active cycle whose end date has passed', () => {
    const demo = harness().as('priya').at(new Date('2027-01-05T02:00:00.000Z'));
    const { data } = demo.get<Cycles>('/cycles?status=ACTIVE');
    expect(data.items[0].isPastEndDate).toBe(true);
  });

  it.each([
    ['status=OPEN', 'status'],
    ['status=CLOSED&includeArchived=true', 'includeArchived'],
    ['includeArchived=yes', 'includeArchived'],
    ['sort=status', 'sort'],
    ['pageSize=500', 'pageSize'],
  ])('refuses the query %s, naming the parameter', (query, parameter) => {
    const { status, error } = harness().as('priya').get(`/cycles?${query}`);
    expect(status).toBe(400);
    expect(error?.details).toEqual({
      fields: [{ path: parameter, message: expect.any(String) }],
    });
  });
});
