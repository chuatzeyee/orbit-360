import type {
  CycleAssignmentSummary,
  CycleDetail,
  CycleReadiness,
  MyReportSummary,
  Page,
  RateeReportDetail,
  UnpagedList,
} from '@orbit360/contract';
import * as sample from '@orbit360/engine/sample';
import { assignmentsOfRater, fillInAndSubmit } from '../testing/answering';
import { CYCLES, PEOPLE, harness, type Harness } from '../testing/harness';

/**
 * The promise of anonymity, proved through the handlers alone: a cycle is
 * created, staffed, answered, closed and released by requests, and then every
 * read the demonstration offers is tried by everyone concerned.
 */

const KOFI = PEOPLE.kofi.id;
const PEER_WORDS = ['Peer remark by Mei', 'Peer remark by Rafael'] as const;

/** Every value stored under a key of this name, anywhere in an answer. */
function valuesAt(
  value: unknown,
  key: string,
  found: unknown[] = [],
): unknown[] {
  if (Array.isArray(value)) {
    value.forEach((each) => valuesAt(each, key, found));
  } else if (typeof value === 'object' && value !== null) {
    for (const [name, inner] of Object.entries(value)) {
      if (name === key) found.push(inner);
      valuesAt(inner, key, found);
    }
  }
  return found;
}

/**
 * A cycle about Kofi with himself, his manager and a peer group of two, under
 * a minimum of three. Self and manager rate at the bottom of every scale; the
 * two peers at the top, with words only they wrote.
 */
function cycleWithTwoPeers(): {
  demo: Harness;
  cycleId: string;
  at: (rest?: string) => string;
} {
  const demo = harness().as('priya');
  const cycleId = demo.post<CycleDetail>('/cycles', {
    name: 'A small peer group',
    surveyVersionId: sample.SAMPLE_SURVEY_VERSION_ID,
    startDate: '2026-12-10',
    endDate: '2026-12-20',
    raterGroups: ['SELF', 'MANAGER', 'PEER'],
    minimum: 3,
  }).data.id;
  const at = (rest = '') => `/cycles/${cycleId}${rest}`;
  demo.post(at('/ratees'), { userIds: [KOFI] });
  demo.post(at('/assignments/generate'));
  for (const peer of ['mei', 'rafael'] as const) {
    demo.post(at('/assignments'), {
      raterId: PEOPLE[peer].id,
      rateeId: KOFI,
      raterGroupType: 'PEER',
    });
  }
  return { demo, cycleId, at };
}

function activate({ demo, at }: ReturnType<typeof cycleWithTwoPeers>): void {
  const answered = demo.as('priya').post(at('/activate'), {
    confirmedSmallGroups: [{ rateeId: KOFI, raterGroupType: 'PEER' }],
  });
  if (answered.status !== 200) throw new Error('The cycle was not activated.');
}

function everyoneAnswers({
  demo,
  cycleId,
}: ReturnType<typeof cycleWithTwoPeers>): void {
  const answer = (
    rater: 'kofi' | 'tomasz' | 'mei' | 'rafael',
    level: 0 | 1,
    comment: string,
  ) => {
    const [assignment] = assignmentsOfRater(demo, cycleId, rater);
    fillInAndSubmit(demo, rater, assignment.id, { level, comment });
  };
  answer('kofi', 0, 'My own view');
  answer('tomasz', 0, 'The manager’s view');
  answer('mei', 1, PEER_WORDS[0]);
  answer('rafael', 1, PEER_WORDS[1]);
}

const reportOf = (cycleId: string) =>
  `/reports/cycles/${cycleId}/ratees/${KOFI}`;

/** Every read an administrator has of the cycle, and of the demonstration around it. */
const adminReads = (cycleId: string): string[] => [
  '/cycles',
  '/admin-home',
  `/cycles/${cycleId}`,
  `/cycles/${cycleId}/ratees`,
  `/cycles/${cycleId}/assignments?pageSize=100`,
  `/cycles/${cycleId}/completion`,
  `/cycles/${cycleId}/readiness`,
  `/cycles/${cycleId}/report-template`,
  `/reports/cycles/${cycleId}`,
  `/reports/cycles/${cycleId}/ratees`,
  reportOf(cycleId),
];

/** Every read anyone signed in has that could concern the cycle. */
const personalReads = (cycleId: string): string[] => [
  '/assignments/mine',
  '/reports/mine',
  '/reports/team',
  reportOf(cycleId),
];

describe('a peer group below the minimum', () => {
  it('must be confirmed, group by group, before the cycle can be activated', () => {
    const scene = cycleWithTwoPeers();
    const { demo, at } = scene;
    const readiness = demo.get<CycleReadiness>(at('/readiness')).data;
    expect(readiness.canActivate).toBe(true);
    expect(readiness.smallGroups).toEqual([
      {
        ratee: expect.objectContaining({ id: KOFI }),
        raterGroupType: 'PEER',
        assignedCount: 2,
        minimum: 3,
      },
    ]);
    const refused = demo.post(at('/activate'), { confirmedSmallGroups: [] });
    expect(refused.status).toBe(409);
    expect(refused.error?.code).toBe('CYCLE_SMALL_GROUPS_NOT_CONFIRMED');
    activate(scene);
    expect(demo.get<CycleDetail>(at()).data.status).toBe('ACTIVE');
  });

  it('gives nobody a result while the cycle is active: there is none to give', () => {
    const scene = cycleWithTwoPeers();
    const { demo, cycleId } = scene;
    activate(scene);
    everyoneAnswers(scene);
    const state = demo.backend.store.read();
    expect(state.resultGroups.filter((row) => row.cycleId === cycleId)).toEqual(
      [],
    );
    expect(state.resultCells.filter((row) => row.cycleId === cycleId)).toEqual(
      [],
    );
    expect(demo.as('priya').get(reportOf(cycleId)).error?.code).toBe(
      'REPORT_CYCLE_NOT_CLOSED',
    );
    for (const person of ['kofi', 'tomasz', 'mei'] as const) {
      expect(demo.as(person).get(reportOf(cycleId)).status).not.toBe(200);
    }
  });

  it('stays withheld after close, release and recompute: what is stored holds no figure for it', () => {
    const scene = cycleWithTwoPeers();
    const { demo, cycleId, at } = scene;
    activate(scene);
    everyoneAnswers(scene);
    demo.as('priya').post(at('/close'));
    demo.post(at('/release-results'));
    demo.post(`/reports/cycles/${cycleId}/recompute`);

    const state = demo.backend.store.read();
    const group = state.resultGroups.find(
      (row) => row.cycleId === cycleId && row.raterGroupType === 'PEER',
    );
    expect(group).toMatchObject({
      outcome: 'WITHHELD',
      attributedRaterId: null,
    });
    const cells = state.resultCells.filter(
      (row) => row.cycleId === cycleId && row.raterGroupType === 'PEER',
    );
    // Whatever is kept of the group is kept empty; and nothing kept of the
    // cycle, in any group, holds a peer's rating or a peer's words.
    for (const cell of cells) {
      expect(cell).toMatchObject({
        withheld: true,
        answerCount: null,
        mean: null,
        median: null,
        mode: null,
        ratingCounts: null,
        optionCounts: null,
        comments: null,
      });
    }
    const kept = state.resultCells.filter((row) => row.cycleId === cycleId);
    expect(kept.length).toBeGreaterThan(0);
    for (const cell of kept) {
      expect(cell.mean === null || cell.mean === 1).toBe(true);
      expect(JSON.stringify(cell.comments)).not.toContain('Peer remark');
    }
  });

  it('is shown to no reader by any sequence of calls: no figure and no word of it', () => {
    const scene = cycleWithTwoPeers();
    const { demo, cycleId, at } = scene;
    activate(scene);
    everyoneAnswers(scene);

    const everything: string[] = [];
    const readAll = () => {
      for (const admin of ['priya', 'morgan'] as const) {
        demo.as(admin);
        everything.push(
          ...adminReads(cycleId).map((address) =>
            JSON.stringify(demo.get(address)),
          ),
        );
      }
      for (const person of [
        'kofi',
        'tomasz',
        'helena',
        'mei',
        'rafael',
        'sana',
      ] as const) {
        demo.as(person);
        everything.push(
          ...personalReads(cycleId).map((address) =>
            JSON.stringify(demo.get(address)),
          ),
        );
      }
    };
    readAll();
    demo.as('priya').post(at('/close'));
    readAll();
    demo.as('priya').post(at('/release-results'));
    readAll();
    demo.as('priya').post(`/reports/cycles/${cycleId}/recompute`);
    readAll();

    for (const text of everything) {
      expect(text).not.toContain(PEER_WORDS[0]);
      expect(text).not.toContain(PEER_WORDS[1]);
    }

    // The report itself, as its ratee, his manager and both administrators read it.
    for (const reader of ['kofi', 'tomasz', 'priya', 'morgan'] as const) {
      const { status, data } = demo
        .as(reader)
        .get<RateeReportDetail>(reportOf(cycleId));
      expect(status).toBe(200);
      const withheld = {
        raterGroupType: 'PEER',
        outcome: 'WITHHELD',
        reason: 'TOO_FEW_RESPONSES',
        minimum: 3,
      };
      expect(
        data.groups.find(({ raterGroupType }) => raterGroupType === 'PEER'),
      ).toEqual(withheld);
      for (const question of data.questions) {
        expect(
          question.cells.find(
            ({ raterGroupType }) => raterGroupType === 'PEER',
          ),
        ).toEqual(withheld);
      }
      // Self and manager answered at the bottom of every scale, the peers at
      // the top: a figure that took in a peer's rating would not be 1.
      for (const key of ['mean', 'median', 'mode']) {
        for (const figure of valuesAt(data, key)) {
          expect(figure === null || figure === 1).toBe(true);
        }
      }
      const text = JSON.stringify(data);
      expect(text).not.toContain(PEOPLE.mei.id);
      expect(text).not.toContain(PEOPLE.rafael.id);
      expect(text).not.toContain(PEOPLE.mei.displayName);
      expect(text).not.toContain(PEOPLE.rafael.displayName);
    }
  });
});

describe('a reviewee before and after release', () => {
  it('cannot read the report until the results are released, and then can', () => {
    const scene = cycleWithTwoPeers();
    const { demo, cycleId, at } = scene;
    activate(scene);
    everyoneAnswers(scene);
    demo.as('priya').post(at('/close'));
    expect(demo.get(reportOf(cycleId)).status).toBe(200);

    for (const reader of ['kofi', 'tomasz'] as const) {
      const refused = demo.as(reader).get(reportOf(cycleId));
      expect(refused.status).not.toBe(200);
      expect(refused.error?.code).toBe('REPORT_NOT_RELEASED');
      expect(refused.data).toBeNull();
    }
    const mine = () =>
      demo.as('kofi').get<UnpagedList<MyReportSummary>>('/reports/mine').data
        .items;
    expect(mine().some(({ cycle }) => cycle.id === cycleId)).toBe(false);

    demo.as('priya').post(at('/release-results'));
    expect(demo.as('kofi').get(reportOf(cycleId)).status).toBe(200);
    expect(demo.as('tomasz').get(reportOf(cycleId)).status).toBe(200);
    expect(mine().some(({ cycle }) => cycle.id === cycleId)).toBe(true);
    // A peer, and a manager of somebody else, never can.
    expect(demo.as('mei').get(reportOf(cycleId)).error?.code).toBe('FORBIDDEN');
    expect(demo.as('ines').get(reportOf(cycleId)).error?.code).toBe(
      'FORBIDDEN',
    );
  });
});

describe('what an administrator sees of an anonymous group', () => {
  it('is who was asked and whether they have answered, never an answer beside a rater', () => {
    const scene = cycleWithTwoPeers();
    const { demo, cycleId, at } = scene;
    activate(scene);
    everyoneAnswers(scene);
    demo.as('priya').post(at('/close'));
    demo.post(at('/release-results'));

    const { items } = demo.get<Page<CycleAssignmentSummary>>(
      at('/assignments?pageSize=100'),
    ).data;
    expect(items).toHaveLength(4);
    for (const assignment of items) {
      expect(Object.keys(assignment).sort()).toEqual([
        'id',
        'ratee',
        'rater',
        'raterGroupType',
        'reviewSessionId',
        'status',
      ]);
    }
    // No administrator can open a rater's form, submitted or not.
    for (const admin of ['priya', 'morgan'] as const) {
      for (const assignment of items.filter(
        ({ rater }) => rater.id !== PEOPLE[admin].id,
      )) {
        expect(
          demo.as(admin).get(`/assignments/${assignment.id}`).error?.code,
        ).toBe('NOT_FOUND');
      }
    }
    // The audit trail names no peer and quotes no answer.
    const trail = JSON.stringify(
      demo.backend.store
        .read()
        .auditEntries.filter((entry) => entry.entityId === cycleId),
    );
    expect(trail).not.toContain(PEOPLE.mei.id);
    expect(trail).not.toContain(PEOPLE.rafael.id);
    expect(trail).not.toContain(PEER_WORDS[0]);
  });

  it('is, where the group is shown, its figures and its comments with nobody’s name on them', () => {
    // The seeded closed cycle: Tomasz has three peers, all submitted, so the group is shown.
    const demo = harness();
    const { closed } = CYCLES;
    const peers = closed.assignments
      .filter((each) => each.ratee === 'tomasz' && each.group === 'PEER')
      .map((each) => PEOPLE[each.rater]);
    expect(peers).toHaveLength(3);
    for (const admin of ['priya', 'morgan'] as const) {
      const { data } = demo
        .as(admin)
        .get<RateeReportDetail>(
          `/reports/cycles/${closed.id}/ratees/${PEOPLE.tomasz.id}`,
        );
      const group = data.groups.find(
        ({ raterGroupType }) => raterGroupType === 'PEER',
      );
      expect(group?.outcome).toBe('SHOWN');
      const peerCells = data.questions.flatMap((question) =>
        question.cells.filter(
          ({ raterGroupType }) => raterGroupType === 'PEER',
        ),
      );
      const text = JSON.stringify([group, peerCells]);
      for (const peer of peers) {
        expect(text).not.toContain(peer.id);
        expect(text).not.toContain(peer.displayName);
        expect(text).not.toContain(peer.username);
      }
      expect(valuesAt([group, peerCells], 'raterId')).toEqual([]);
      expect(valuesAt([group, peerCells], 'rater')).toEqual([]);
    }
  });
});
