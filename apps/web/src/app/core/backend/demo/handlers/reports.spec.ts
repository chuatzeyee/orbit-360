import type {
  CycleResultsDetail,
  MyReportSummary,
  Page,
  RateeReportDetail,
  RateeReportSummary,
  TeamCycleReportsSummary,
  UnpagedList,
} from '@orbit360/contract';
import { CYCLES, NOW, PEOPLE, harness, type Harness } from '../testing/harness';

const CLOSED = CYCLES.closed.id;
const ACTIVE = CYCLES.active.id;
const DRAFT = CYCLES.draft.id;
const NOBODY = '99999999-0000-4000-8000-000000000001';

const report = (cycleId: string, rateeId: string): string =>
  `/reports/cycles/${cycleId}/ratees/${rateeId}`;

/** Takes the release of the closed cycle's results back, as an administrator would. */
function withdraw(demo: Harness): void {
  demo.backend.store.apply((draft) => {
    draft.cycles = draft.cycles.map((cycle) =>
      cycle.id === CLOSED ? { ...cycle, resultsReleased: false } : cycle,
    );
  });
}

describe('reading a report', () => {
  it('gives a ratee their own released report, built by the engine with the default design', () => {
    const { status, data, headers } = harness()
      .as('tomasz')
      .get<RateeReportDetail>(report(CLOSED, PEOPLE.tomasz.id));
    expect(status).toBe(200);
    expect(headers['Cache-Control']).toBe('no-store');
    expect(data.cycle).toMatchObject({
      id: CLOSED,
      name: 'Spring feedback round',
    });
    expect(data.ratee).toEqual({
      id: PEOPLE.tomasz.id,
      displayName: 'Tomasz Vale',
      jobTitle: 'Engineering Manager',
      unit: 'PE',
      unitLevel: 'Division',
    });
    expect(data.recordedManager).toEqual({
      id: PEOPLE.helena.id,
      displayName: 'Helena Brook',
    });
    expect(data.resultsReleased).toBe(true);
    expect(data.template.isStandard).toBe(false);
    expect(data.groups.map((group) => group.outcome)).toEqual([
      'SHOWN',
      'SHOWN',
      'SHOWN',
      'SHOWN',
    ]);
    expect(data.questions).toHaveLength(21);
    expect(data.combined).not.toBeNull();
    expect(data.layout.blocks.length).toBeGreaterThan(0);
  });

  it('checks the stored design again when it reads it: one written past the checks gives way to the standard, and the report says so', () => {
    const demo = harness();
    const before = demo
      .as('tomasz')
      .get<RateeReportDetail>(report(CLOSED, PEOPLE.tomasz.id)).data;
    expect(before.template.inPlaceOf).toBeUndefined();
    const boundTo = demo.backend.store
      .read()
      .cycles.find(({ id }) => id === CLOSED)?.reportTemplateVersionId;
    demo.backend.store.apply((draft) => {
      draft.reportTemplateVersions = draft.reportTemplateVersions.map(
        (version) =>
          version.id === boundTo && version.definition.schemaVersion === 2
            ? {
                ...version,
                definition: {
                  ...version.definition,
                  data: {
                    ...version.definition.data,
                    minimums: { figures: 1, comments: 1 },
                  },
                },
              }
            : version,
      );
    });
    const { status, data } = demo
      .as('tomasz')
      .get<RateeReportDetail>(report(CLOSED, PEOPLE.tomasz.id));
    expect(status).toBe(200);
    expect(data.template.isStandard).toBe(true);
    expect(data.template.inPlaceOf).toEqual({
      name: expect.any(String),
      versionNumber: expect.any(Number),
    });
    // Nothing of the broken design is applied: the groups are held to the product's own minimum.
    expect(data.groups.map((group) => group.outcome)).toEqual(
      before.groups.map((group) => group.outcome),
    );
  });

  it('names the manager who answered, and never a peer or a direct report', () => {
    const { data } = harness()
      .as('tomasz')
      .get<RateeReportDetail>(report(CLOSED, PEOPLE.tomasz.id));
    const text = JSON.stringify(data);
    expect(data.groups[1]).toMatchObject({
      raterGroupType: 'MANAGER',
      rater: { displayName: 'Helena Brook' },
    });
    for (const rater of ['ines', 'priya', 'morgan', 'kofi', 'mei'] as const) {
      expect(text).not.toContain(PEOPLE[rater].id);
      expect(text).not.toContain(PEOPLE[rater].displayName);
    }
  });

  it('withholds a peer group below the minimum as a marker, with no count and no answer', () => {
    const { data } = harness()
      .as('mei')
      .get<RateeReportDetail>(report(CLOSED, PEOPLE.mei.id));
    const peers = data.groups.find((group) => group.raterGroupType === 'PEER');
    expect(peers).toEqual({
      raterGroupType: 'PEER',
      outcome: 'WITHHELD',
      reason: 'TOO_FEW_RESPONSES',
      minimum: 3,
    });
    for (const question of data.questions) {
      const cell = question.cells.find(
        (each) => each.raterGroupType === 'PEER',
      );
      expect(cell).toEqual({
        raterGroupType: 'PEER',
        outcome: 'WITHHELD',
        reason: 'TOO_FEW_RESPONSES',
        minimum: 3,
      });
    }
  });

  it('is the same report for every reader who may read it', () => {
    const demo = harness();
    const address = report(CLOSED, PEOPLE.kofi.id);
    const own = demo.as('kofi').get(address).data;
    expect(demo.as('tomasz').get(address).data).toEqual(own);
    expect(demo.as('priya').get(address).data).toEqual(own);
    expect(demo.as('morgan').get(address).data).toEqual(own);
  });

  it('gives a report to the ratee’s recorded manager, and to no other manager', () => {
    const demo = harness();
    const address = report(CLOSED, PEOPLE.kofi.id);
    expect(demo.as('tomasz').get(address).status).toBe(200);
    const other = demo.as('ines').get(address);
    expect(other.status).toBe(403);
    expect(other.error?.code).toBe('FORBIDDEN');
  });

  it.each([
    ['another person’s report', CLOSED, PEOPLE.mei.id],
    ['a person who was not reviewed in the cycle', CLOSED, PEOPLE.rafael.id],
    ['a cycle that does not exist', NOBODY, PEOPLE.kofi.id],
    ['a person who does not exist', CLOSED, NOBODY],
    ['their own place in a draft cycle', DRAFT, PEOPLE.kofi.id],
  ])(
    'refuses %s as forbidden, in the same words, whether or not it exists',
    (_, cycleId, rateeId) => {
      const { status, error, data } = harness()
        .as('kofi')
        .get(report(cycleId, rateeId));
      expect(status).toBe(403);
      expect(error).toEqual({
        code: 'FORBIDDEN',
        message: 'You do not have access to this.',
      });
      expect(data).toBeNull();
    },
  );

  it('refuses a report by its address to somebody who is not signed in', () => {
    const { status, error } = harness().get(report(CLOSED, PEOPLE.kofi.id));
    expect(status).toBe(401);
    expect(error?.code).toBe('UNAUTHENTICATED');
  });

  it('refuses a malformed identifier in the address, naming it', () => {
    const { status, error } = harness()
      .as('kofi')
      .get(`/reports/cycles/${CLOSED}/ratees/kofi`);
    expect(status).toBe(400);
    expect(error?.code).toBe('VALIDATION_FAILED');
    expect(error?.details).toEqual({
      fields: [{ path: 'rateeId', message: expect.any(String) }],
    });
  });

  it('holds a ratee and their manager to the release, and an administrator not', () => {
    const demo = harness();
    withdraw(demo);
    const address = report(CLOSED, PEOPLE.kofi.id);
    for (const reader of ['kofi', 'tomasz'] as const) {
      const refused = demo.as(reader).get(address);
      expect(refused.status).toBe(403);
      expect(refused.error?.code).toBe('REPORT_NOT_RELEASED');
    }
    const given = demo.as('priya').get<RateeReportDetail>(address);
    expect(given.status).toBe(200);
    expect(given.data.resultsReleased).toBe(false);
  });

  it('tells a ratee of a cycle still open that the report is not released', () => {
    const { status, error } = harness()
      .as('rafael')
      .get(report(ACTIVE, PEOPLE.rafael.id));
    expect(status).toBe(403);
    expect(error?.code).toBe('REPORT_NOT_RELEASED');
  });

  it('tells an administrator why there is no report to give', () => {
    const demo = harness().as('priya');
    const missing = demo.get(report(NOBODY, PEOPLE.kofi.id));
    expect([missing.status, missing.error?.code]).toEqual([
      404,
      'REPORT_NOT_FOUND',
    ]);
    const notRatee = demo.get(report(CLOSED, PEOPLE.rafael.id));
    expect(notRatee.error?.code).toBe('REPORT_NOT_FOUND');
    const open = demo.get(report(ACTIVE, PEOPLE.rafael.id));
    expect([open.status, open.error?.code]).toEqual([
      409,
      'REPORT_CYCLE_NOT_CLOSED',
    ]);
    demo.backend.store.apply((draft) => {
      draft.cycles = draft.cycles.map((cycle) =>
        cycle.id === CLOSED
          ? { ...cycle, resultsStatus: 'FAILED', resultsComputedAt: null }
          : cycle,
      );
    });
    const notReady = demo.get(report(CLOSED, PEOPLE.kofi.id));
    expect([notReady.status, notReady.error?.code]).toEqual([
      409,
      'REPORT_RESULTS_NOT_READY',
    ]);
    expect(notReady.error?.details).toEqual({ resultsStatus: 'FAILED' });
  });
});

describe('the lists of reports to read', () => {
  type Mine = UnpagedList<MyReportSummary>;
  type Team = UnpagedList<TeamCycleReportsSummary>;

  it('lists the released reports about the signed-in person', () => {
    const { data } = harness().as('tomasz').get<Mine>('/reports/mine');
    expect(data.items).toEqual([
      {
        cycle: {
          id: CLOSED,
          name: 'Spring feedback round',
          closedAt: expect.stringMatching(/Z$/),
        },
        rateeId: PEOPLE.tomasz.id,
      },
    ]);
  });

  it('lists nothing for a person no released report is about', () => {
    expect(
      harness().as('rafael').get<Mine>('/reports/mine').data.items,
    ).toEqual([]);
  });

  it('lists a manager’s direct reports by name under each released cycle, by the reporting line and not the role', () => {
    const demo = harness();
    expect(demo.as('tomasz').get<Team>('/reports/team').data.items).toEqual([
      {
        cycle: expect.objectContaining({ id: CLOSED }),
        ratees: [
          { id: PEOPLE.kofi.id, displayName: 'Kofi Mensah-Reid' },
          { id: PEOPLE.mei.id, displayName: 'Mei Tanaka-Wells' },
        ],
      },
    ]);
    expect(
      demo
        .as('helena')
        .get<Team>('/reports/team')
        .data.items[0].ratees.map(({ displayName }) => displayName),
    ).toEqual(['Ines Okafor', 'Tomasz Vale']);
    expect(demo.as('kofi').get<Team>('/reports/team').data.items).toEqual([]);
  });

  it('lists nothing to anyone until the results are released, an administrator included', () => {
    const demo = harness();
    withdraw(demo);
    expect(demo.as('tomasz').get<Mine>('/reports/mine').data.items).toEqual([]);
    expect(demo.as('tomasz').get<Team>('/reports/team').data.items).toEqual([]);
  });

  it('asks for a signed-in person', () => {
    expect(harness().get('/reports/mine').status).toBe(401);
    expect(harness().get('/reports/team').status).toBe(401);
  });
});

describe('a cycle’s reports, for administrators', () => {
  type Ratees = Page<RateeReportSummary>;
  const list = `/reports/cycles/${CLOSED}/ratees`;

  it('refuses everyone below an HR administrator', () => {
    for (const address of [`/reports/cycles/${CLOSED}`, list]) {
      const refused = harness().as('tomasz').get(address);
      expect([refused.status, refused.error?.code]).toEqual([403, 'FORBIDDEN']);
    }
    const again = harness()
      .as('tomasz')
      .post(`/reports/cycles/${CLOSED}/recompute`);
    expect(again.error?.code).toBe('FORBIDDEN');
  });

  it('gives the state of a closed cycle’s results', () => {
    const { data } = harness()
      .as('priya')
      .get<CycleResultsDetail>(`/reports/cycles/${CLOSED}`);
    expect(data).toEqual({
      cycleId: CLOSED,
      cycleName: 'Spring feedback round',
      cycleStatus: 'CLOSED',
      closedAt: expect.any(String),
      rateeCount: 5,
      resultsStatus: 'COMPUTED',
      resultsComputedAt: expect.any(String),
      resultsFailureReason: null,
      excludedAnswerCount: 0,
      resultsReleased: true,
      canRecompute: true,
    });
  });

  it('gives the state of a cycle still open, which has no results', () => {
    const { data } = harness()
      .as('priya')
      .get<CycleResultsDetail>(`/reports/cycles/${ACTIVE}`);
    expect(data).toMatchObject({
      cycleStatus: 'ACTIVE',
      closedAt: null,
      resultsStatus: null,
      resultsComputedAt: null,
      excludedAnswerCount: null,
      canRecompute: false,
    });
  });

  it('says so when there is no such cycle', () => {
    const { status, error } = harness()
      .as('priya')
      .get(`/reports/cycles/${NOBODY}`);
    expect([status, error?.code]).toEqual([404, 'REPORT_NOT_FOUND']);
  });

  it('lists the cycle’s ratees by name, fifty to a page, each with completion and the groups not shown', () => {
    const { data } = harness().as('priya').get<Ratees>(list);
    expect(data).toMatchObject({ total: 5, page: 1, pageSize: 50 });
    expect(data.items.map(({ ratee }) => ratee.displayName)).toEqual([
      'Ines Okafor',
      'Jonas Lindqvist',
      'Kofi Mensah-Reid',
      'Mei Tanaka-Wells',
      'Tomasz Vale',
    ]);
    const mei = data.items[3];
    expect(mei).toEqual({
      ratee: {
        id: PEOPLE.mei.id,
        displayName: 'Mei Tanaka-Wells',
        username: 'mei.tanaka-wells',
        unit: expect.objectContaining({ code: 'PE', isActive: true }),
        isActive: true,
      },
      completion: { submittedCount: 4, assignedCount: 5 },
      groupsNotShown: ['PEER', 'DIRECT_REPORT'],
    });
    expect(data.items[4].groupsNotShown).toEqual([]);
  });

  it('searches by display name, pages, and orders by completion', () => {
    const demo = harness().as('priya');
    expect(
      demo
        .get<Ratees>(`${list}?search=%20KOFI%20`)
        .data.items.map(({ ratee }) => ratee.id),
    ).toEqual([PEOPLE.kofi.id]);
    const second = demo.get<Ratees>(`${list}?page=2&pageSize=2`).data;
    expect(second).toMatchObject({ total: 5, page: 2, pageSize: 2 });
    expect(second.items.map(({ ratee }) => ratee.displayName)).toEqual([
      'Kofi Mensah-Reid',
      'Mei Tanaka-Wells',
    ]);
    const beyond = demo.get<Ratees>(`${list}?page=9`).data;
    expect(beyond).toMatchObject({ items: [], total: 5 });
    const byCompletion = demo.get<Ratees>(`${list}?sort=completion`).data;
    expect(byCompletion.items[0].ratee.id).toBe(PEOPLE.mei.id);
    const reversed = demo.get<Ratees>(
      `${list}?sort=displayName&direction=desc`,
    ).data;
    expect(reversed.items[0].ratee.displayName).toBe('Tomasz Vale');
  });

  it.each([
    ['pageSize=0', 'pageSize'],
    ['pageSize=101', 'pageSize'],
    ['page=first', 'page'],
    ['sort=average', 'sort'],
    ['direction=desc', 'direction'],
    ['search=%20', 'search'],
    ['rater=someone', 'rater'],
  ])('refuses the query %s, naming the parameter', (query, parameter) => {
    const { status, error } = harness().as('priya').get(`${list}?${query}`);
    expect(status).toBe(400);
    expect(error?.code).toBe('VALIDATION_FAILED');
    expect(error?.details).toEqual({
      fields: [{ path: parameter, message: expect.any(String) }],
    });
  });

  it('has no list for a cycle that is not closed', () => {
    const { status, error } = harness()
      .as('priya')
      .get(`/reports/cycles/${ACTIVE}/ratees`);
    expect([status, error?.code]).toEqual([409, 'REPORT_CYCLE_NOT_CLOSED']);
  });

  it('computes a closed cycle’s results again, and records who asked', () => {
    const later = new Date(NOW.getTime() + 60_000);
    const demo = harness().as('priya').at(later);
    const { status, data } = demo.post<CycleResultsDetail>(
      `/reports/cycles/${CLOSED}/recompute`,
    );
    expect(status).toBe(200);
    expect(data).toMatchObject({
      resultsStatus: 'COMPUTED',
      resultsComputedAt: later.toISOString(),
      resultsReleased: true,
    });
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'RESULTS_RECOMPUTED',
      actorId: PEOPLE.priya.id,
      entityType: 'CYCLE',
      entityId: CLOSED,
    });
    expect(demo.get(report(CLOSED, PEOPLE.mei.id)).status).toBe(200);
  });

  it('computes again only for a closed cycle, and says which state the cycle is in', () => {
    const demo = harness().as('priya');
    const open = demo.post(`/reports/cycles/${ACTIVE}/recompute`);
    expect([open.status, open.error?.code]).toEqual([
      409,
      'RESULTS_NOT_RECOMPUTABLE',
    ]);
    expect(open.error?.details).toEqual({ cycleStatus: 'ACTIVE' });
    expect(demo.post(`/reports/cycles/${NOBODY}/recompute`).error?.code).toBe(
      'REPORT_NOT_FOUND',
    );
  });
});
