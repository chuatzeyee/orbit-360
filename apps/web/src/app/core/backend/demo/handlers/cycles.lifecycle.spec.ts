import type {
  AssignmentGenerationResult,
  CycleCompletionSummary,
  CycleDetail,
  CycleReadiness,
  CycleReportTemplateBinding,
  Page,
  RateeReportSummary,
} from '@orbit360/contract';
import * as sample from '@orbit360/engine/sample';
import { CYCLES, PEOPLE, harness } from '../testing/harness';

const { closed, active, draft } = CYCLES;
const VERSION = sample.SAMPLE_SURVEY_VERSION_ID;

const winter = (given: object = {}) => ({
  name: '  Winter round ',
  surveyVersionId: VERSION,
  startDate: '2026-12-15',
  endDate: '2027-01-15',
  raterGroups: ['PEER', 'SELF', 'MANAGER'],
  ...given,
});

const fieldsOf = (answered: { error?: { details?: unknown } }): string[] =>
  (answered.error?.details as { fields: { path: string }[] }).fields.map(
    ({ path }) => path,
  );

describe('creating a cycle', () => {
  it('makes a draft with its groups in the fixed order and the one minimum of its anonymous groups', () => {
    const demo = harness().as('priya');
    const { status, data } = demo.post<CycleDetail>('/cycles', winter());
    expect(status).toBe(200);
    expect(data).toMatchObject({
      name: 'Winter round',
      description: null,
      status: 'DRAFT',
      startDate: '2026-12-15',
      endDate: '2027-01-15',
      minimum: 3,
      rateeCount: 0,
      assignmentCount: 0,
      createdBy: { id: PEOPLE.priya.id, displayName: 'Priya Castellan' },
      createdAt: '2026-12-10T02:00:00.000Z',
      activatedAt: null,
      resultsStatus: null,
      resultsReleased: false,
    });
    expect(data.raterGroups).toEqual([
      {
        raterGroupType: 'SELF',
        isAnonymous: false,
        minimum: null,
        assignmentCount: 0,
      },
      {
        raterGroupType: 'MANAGER',
        isAnonymous: false,
        minimum: null,
        assignmentCount: 0,
      },
      {
        raterGroupType: 'PEER',
        isAnonymous: true,
        minimum: 3,
        assignmentCount: 0,
      },
    ]);
    expect(demo.get<CycleDetail>(`/cycles/${data.id}`).data).toEqual(data);
    const entry = demo.backend.store.read().auditEntries.at(-1);
    expect(entry).toMatchObject({
      action: 'CYCLE_CREATED',
      actorId: PEOPLE.priya.id,
      entityId: data.id,
    });
  });

  it('takes a stated minimum, and refuses one where no anonymous group could hold it', () => {
    const demo = harness().as('priya');
    expect(
      demo.post<CycleDetail>('/cycles', winter({ minimum: 5 })).data.minimum,
    ).toBe(5);
    const refused = demo.post(
      '/cycles',
      winter({ name: 'Other', raterGroups: ['SELF'], minimum: 5 }),
    );
    expect(refused.status).toBe(400);
    expect(fieldsOf(refused)).toEqual(['minimum']);
  });

  it.each([
    [{ name: '   ' }, 'name'],
    [{ endDate: '2026-12-15' }, 'endDate'],
    [{ startDate: '15 December' }, 'startDate'],
    [{ raterGroups: [] }, 'raterGroups'],
    [{ raterGroups: ['SELF', 'SELF'] }, 'raterGroups'],
    [{ minimum: 2 }, 'minimum'],
    [{ isAnonymous: false }, 'isAnonymous'],
    [{ surveyVersionId: 'latest' }, 'surveyVersionId'],
  ])('refuses %j, naming the field', (given, path) => {
    const refused = harness().as('priya').post('/cycles', winter(given));
    expect(refused.status).toBe(400);
    expect(fieldsOf(refused)).toContain(path);
  });

  it('refuses a name already in use, whatever its letter case, and a version not on offer', () => {
    const demo = harness().as('priya');
    const taken = demo.post(
      '/cycles',
      winter({ name: closed.name.toUpperCase() }),
    );
    expect(taken.status).toBe(409);
    expect(taken.error?.code).toBe('CYCLE_NAME_TAKEN');
    const unknown = demo.post(
      '/cycles',
      winter({ surveyVersionId: PEOPLE.kofi.id }),
    );
    expect(unknown.status).toBe(400);
    expect(unknown.error).toMatchObject({
      code: 'CYCLE_SURVEY_VERSION_NOT_AVAILABLE',
      details: { reason: 'NOT_FOUND' },
    });
    expect(demo.backend.store.read().cycles).toHaveLength(3);
  });

  it('is for administrators only, like every operation on a cycle', () => {
    const demo = harness().as('tomasz');
    expect(demo.post('/cycles', winter()).error?.code).toBe('FORBIDDEN');
    for (const address of [
      '',
      '/readiness',
      '/ratees',
      '/assignments',
      '/completion',
      '/report-template',
    ]) {
      expect(demo.get(`/cycles/${active.id}${address}`).status).toBe(403);
    }
    for (const address of [
      '/activate',
      '/close',
      '/release-results',
      '/assignments/generate',
    ]) {
      expect(demo.post(`/cycles/${active.id}${address}`).status).toBe(403);
    }
    expect(harness().get(`/cycles/${active.id}`).status).toBe(401);
  });

  it('answers not found for a cycle that does not exist', () => {
    const demo = harness().as('priya');
    expect(demo.get(`/cycles/${PEOPLE.kofi.id}`).error?.code).toBe('NOT_FOUND');
    expect(demo.post(`/cycles/${PEOPLE.kofi.id}/close`).error?.code).toBe(
      'NOT_FOUND',
    );
    expect(demo.get('/cycles/nonsense').status).toBe(400);
  });
});

describe('readiness and activation', () => {
  const at = (rest: string) => `/cycles/${draft.id}${rest}`;

  it('reports what stops activation and what is only a warning, and changes nothing', () => {
    const demo = harness().as('priya');
    const before = demo.backend.store.read();
    const { data } = demo.get<CycleReadiness>(at('/readiness'));
    expect(data).toMatchObject({
      canActivate: false,
      blockers: {
        hasNoAssignments: true,
        endDateHasPassed: false,
        invalidAssignments: [],
      },
      smallGroups: [],
      warnings: { isBeforeStartDate: true, isSurveyArchived: false },
      raterCount: 0,
      rateeCount: 2,
      assignmentCount: 0,
    });
    expect(
      data.warnings.rateesWithoutAssignments.map(
        ({ displayName }) => displayName,
      ),
    ).toEqual(['Bao Nguyen-Hart', 'Leila Farrow']);
    expect(demo.backend.store.read().cycles).toEqual(before.cycles);
  });

  it('is asked of a draft only', () => {
    const refused = harness().as('priya').get(`/cycles/${active.id}/readiness`);
    expect(refused.status).toBe(409);
    expect(refused.error).toMatchObject({
      code: 'CYCLE_NOT_DRAFT',
      details: { status: 'ACTIVE' },
    });
  });

  it('refuses to activate a cycle that is not ready, with the readiness as it stands', () => {
    const refused = harness()
      .as('priya')
      .post(at('/activate'), { confirmedSmallGroups: [] });
    expect(refused.status).toBe(409);
    expect(refused.error?.code).toBe('CYCLE_NOT_READY');
    const { readiness } = refused.error?.details as {
      readiness: CycleReadiness;
    };
    expect(readiness.blockers.hasNoAssignments).toBe(true);
  });

  it('activates a ready draft, and from then on its reviewees and assignments are fixed', () => {
    const demo = harness().as('priya');
    demo.post<AssignmentGenerationResult>(at('/assignments/generate'));
    const { status, data } = demo.post<CycleDetail>(at('/activate'), {
      confirmedSmallGroups: [],
    });
    expect(status).toBe(200);
    expect(data).toMatchObject({
      status: 'ACTIVE',
      activatedBy: { id: PEOPLE.priya.id },
      activatedAt: '2026-12-10T02:00:00.000Z',
      assignmentCount: 4,
    });

    const [assignment] = demo.backend.store
      .read()
      .assignments.filter(({ cycleId }) => cycleId === draft.id);
    const frozen = [
      demo.post(at('/ratees'), { userIds: [PEOPLE.kofi.id] }),
      demo.post(at('/assignments'), {
        raterId: PEOPLE.kofi.id,
        rateeId: PEOPLE.bao.id,
        raterGroupType: 'PEER',
      }),
      demo.delete(at(`/assignments/${assignment.id}`)),
      demo.post(at('/assignments/generate')),
    ];
    for (const refused of frozen) {
      expect(refused.status).toBe(409);
      expect(refused.error).toMatchObject({
        code: 'CYCLE_NOT_DRAFT',
        details: { status: 'ACTIVE' },
      });
    }
    expect(
      demo.backend.store
        .read()
        .assignments.filter(({ cycleId }) => cycleId === draft.id),
    ).toHaveLength(4);

    const again = demo.post(at('/activate'), { confirmedSmallGroups: [] });
    expect(again.error).toMatchObject({
      code: 'CYCLE_TRANSITION_NOT_ALLOWED',
      details: { status: 'ACTIVE' },
    });
  });

  it('refuses a body of the wrong shape', () => {
    const demo = harness().as('priya');
    expect(fieldsOf(demo.post(at('/activate'), {}))).toEqual([
      'confirmedSmallGroups',
    ]);
    expect(
      fieldsOf(
        demo.post(at('/activate'), {
          confirmedSmallGroups: [
            { rateeId: PEOPLE.bao.id, raterGroupType: 'SELF' },
          ],
        }),
      ),
    ).toEqual(['confirmedSmallGroups.0.raterGroupType']);
  });
});

describe('completion, closing and release', () => {
  const at = (rest: string) => `/cycles/${active.id}${rest}`;

  it('counts who has taken part from statuses alone', () => {
    const { data } = harness()
      .as('priya')
      .get<CycleCompletionSummary>(at('/completion'));
    expect(data.overall).toEqual({
      totalCount: 31,
      submittedCount: 9,
      inProgressCount: 5,
      notStartedCount: 17,
      outstandingCount: 22,
      percentComplete: 29,
    });
    expect(data.groups.map(({ raterGroupType }) => raterGroupType)).toEqual([
      'SELF',
      'MANAGER',
      'PEER',
      'DIRECT_REPORT',
    ]);
    expect(data.isFinal).toBe(false);
    expect(data.rateesBelowMinimumCount).toBeGreaterThan(0);
  });

  it('holds no result while a cycle is active, and computes and stores them on closing', () => {
    const demo = harness().as('priya');
    const resultsOf = () =>
      demo.backend.store
        .read()
        .resultCells.filter(({ cycleId }) => cycleId === active.id);
    expect(resultsOf()).toEqual([]);
    expect(demo.post(at('/release-results')).error?.code).toBe(
      'CYCLE_TRANSITION_NOT_ALLOWED',
    );

    const { status, data } = demo.post<CycleDetail>(at('/close'));
    expect(status).toBe(200);
    expect(data).toMatchObject({
      status: 'CLOSED',
      closedBy: { id: PEOPLE.priya.id },
      closedAt: '2026-12-10T02:00:00.000Z',
      resultsStatus: 'COMPUTED',
      resultsComputedAt: '2026-12-10T02:00:00.000Z',
      resultsReleased: false,
    });
    expect(resultsOf().length).toBeGreaterThan(0);
    expect(
      demo.get<CycleCompletionSummary>(at('/completion')).data.isFinal,
    ).toBe(true);
    expect(demo.post(at('/close')).error).toMatchObject({
      code: 'CYCLE_TRANSITION_NOT_ALLOWED',
      details: { status: 'CLOSED' },
    });
  });

  it('lists the reports of a closed cycle, and releases its results once', () => {
    const demo = harness().as('priya');
    expect(demo.get(`/reports/cycles/${active.id}/ratees`).status).not.toBe(
      200,
    );
    demo.post(at('/close'));
    const reports = demo.get<Page<RateeReportSummary>>(
      `/reports/cycles/${active.id}/ratees`,
    );
    expect(reports.data.total).toBe(active.ratees.length);

    demo.at(new Date('2026-12-12T02:00:00.000Z'));
    const released = demo.post<CycleDetail>(at('/release-results'));
    expect(released.data).toMatchObject({
      resultsReleased: true,
      resultsReleaseChangedBy: { id: PEOPLE.priya.id },
      resultsReleaseChangedAt: '2026-12-12T02:00:00.000Z',
    });
    const again = demo.post(at('/release-results'));
    expect(again.status).toBe(409);
    expect(again.error?.code).toBe('CYCLE_RESULTS_ALREADY_RELEASED');
    const actions = demo.backend.store
      .read()
      .auditEntries.map(({ action }) => action);
    expect(actions).toEqual(
      expect.arrayContaining(['CYCLE_CLOSED', 'RESULTS_RELEASED']),
    );
  });

  it('refuses a release while the results are not in place', () => {
    const demo = harness().as('priya');
    demo.post(at('/close'));
    demo.backend.store.apply((state) => {
      state.cycles = state.cycles.map((cycle) =>
        cycle.id === active.id
          ? { ...cycle, resultsComputedAt: null, resultsStatus: 'FAILED' }
          : cycle,
      );
    });
    expect(demo.post(at('/release-results')).error).toMatchObject({
      code: 'CYCLE_RESULTS_NOT_READY',
      details: { resultsStatus: 'FAILED' },
    });
  });
});

describe('the report template a cycle is bound to', () => {
  type Binding = CycleReportTemplateBinding;
  const of = (id: string) => `/cycles/${id}/report-template`;

  it('names the reel, the default design, and when the results were first released', () => {
    const demo = harness().as('priya');
    const bound = demo.get<Binding>(of(active.id)).data;
    expect(bound).toMatchObject({
      cycleId: active.id,
      templateName: 'Reel',
      versionNumber: 1,
      isStandard: false,
      frozenAt: null,
    });
    expect(demo.get<Binding>(of(closed.id)).data.frozenAt).toEqual(
      expect.any(String),
    );
  });

  it('keeps the binding where the same version is chosen, and refuses a stale or unknown choice', () => {
    const demo = harness().as('priya');
    const bound = demo.get<Binding>(of(active.id)).data;
    const body = {
      templateVersionId: bound.templateVersionId,
      expectedCurrentVersionId: bound.templateVersionId,
      confirmedChangedQuestions: [],
    };
    expect(demo.put<Binding>(of(active.id), body).data).toEqual(bound);
    const stale = demo.put(of(active.id), {
      ...body,
      expectedCurrentVersionId: PEOPLE.kofi.id,
    });
    expect(stale.error?.code).toBe('CYCLE_REPORT_TEMPLATE_STALE');
    const unknown = demo.put(of(active.id), {
      ...body,
      templateVersionId: PEOPLE.kofi.id,
    });
    expect(unknown.status).toBe(404);
    expect(unknown.error?.code).toBe('REPORT_TEMPLATE_NOT_FOUND');
  });
});
