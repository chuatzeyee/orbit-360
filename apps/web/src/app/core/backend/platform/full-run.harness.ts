import { TEST_DECLARATION } from './testing/declaration';
import { describe, expect, it } from 'vitest';
import { CYCLES, PEOPLE, harness } from '../demo/testing/harness';
import type { Answered } from '../demo/testing/harness';
import type { RouteKey } from '../registry';
import { LOGO_MAX_BYTES } from './logo';
import { OPERATIONS } from './operations';
import { matchRoute } from './route-match';
import { dataOf, platformAs, type Platform } from './testing/platform';
import { shapeDifferences } from './testing/shape';

/**
 * One whole run through the platform backend at the local harness, every
 * request by the address a page asks for. Beside each answer stands the
 * demonstration's answer for the same route, and the two are held to the
 * same fields: the pages are written against the demonstration's.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

// The smallest PNG there is: one transparent pixel.
const PIXEL = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  ),
  (each) => each.charCodeAt(0),
);

const covered = new Set<RouteKey>();
const faults: string[] = [];

/** Holds the platform's answer to the demonstration's for one route. Free content is not compared. */
function conform(
  key: RouteKey,
  shown: Answered<Any>,
  given: Answered<Any>,
  open: readonly string[] = [],
): void {
  covered.add(key);
  if (shown.status >= 400) {
    faults.push(`${key}: the demonstration refused, ${shown.error?.code}`);
    return;
  }
  if (given.status >= 400) {
    faults.push(
      `${key}: refused ${given.status} ${given.error?.code} ${given.error?.message} ${JSON.stringify(given.error?.details ?? null)}`,
    );
    return;
  }
  faults.push(
    ...shapeDifferences(shown.data, given.data, [
      'definition',
      'privacyPolicy',
      'termsOfUse',
      'report',
      ...open,
    ])
      // What the platform adds to an answer breaks no page.
      .filter((each) => !each.endsWith("not in the demonstration's answer"))
      .map((each) => `${key}: ${each}`),
  );
}

const QUESTIONS = [
  {
    type: 'RATING',
    title: 'Listens',
    text: 'Listens before deciding',
    selfText: 'I listen before deciding',
    category: 'Collaboration',
    isRequired: true,
    scale: { min: 1, max: 5, step: 1, minLabel: 'Rarely', maxLabel: 'Always' },
    ratingDisplay: 'STARS',
  },
  {
    type: 'TEXT',
    title: 'One thing',
    text: 'One thing to keep doing',
    selfText: null,
    category: 'Collaboration',
    isRequired: false,
  },
  {
    type: 'MCQ',
    title: 'Pace',
    text: 'The pace of work is',
    selfText: null,
    category: 'Delivery',
    isRequired: false,
    allowsMultiple: false,
    options: [{ text: 'Too slow' }, { text: 'About right' }],
  },
];

const draftOf = (editCounter: number) => ({
  editCounter,
  title: 'How we work',
  description: 'A short questionnaire',
  displayMode: 'SEQUENTIAL',
  sections: [
    { name: 'Working together', description: null, questions: QUESTIONS },
  ],
});

describe('a whole run on the platform, held to the demonstration', () => {
  const demo = harness().as('priya');
  let admin: Platform;
  let workspace: string;
  let boss: Platform & { personId: string };
  let ratee: Platform & { personId: string };
  let peers: (Platform & { personId: string })[];
  let reports: (Platform & { personId: string })[];
  let versionId: string;
  let cycleId: string;
  /** The demonstration's own draft run, made beside the platform's. */
  let demoCycleId: string;
  const everyone = () => [admin, boss, ratee, ...peers, ...reports];

  async function join(
    name: string,
    role: string,
    managerId: string | null = null,
  ): Promise<Platform & { personId: string }> {
    const who = await platformAs(name);
    const added = await admin.post<Any>('/users', {
      username: who.signed.persona,
      displayName: `${name} Example`,
      email: who.signed.email,
      role,
      managerId,
    });
    const person = dataOf(added).person;
    const invitations = await who.backend.api.invitations();
    expect(invitations.ok && invitations.data.items.length).toBe(1);
    const accepted = await who.backend.api.acceptInvitation(person.id);
    expect(accepted.ok).toBe(true);
    who.signed.choose(workspace);
    return Object.assign(who, { personId: person.id as string });
  }

  it('creates a workspace, invites seven people and each accepts', async () => {
    let drawn = 0;
    admin = await platformAs('ada', {
      // Too large at the first size, small enough at the second.
      drawLogo: () =>
        Promise.resolve(
          ++drawn === 1 ? new Uint8Array(LOGO_MAX_BYTES + 1) : PIXEL,
        ),
    });
    // Before any workspace: the configuration, and settings that are Orbit's own.
    conform(
      'GET /public-config',
      demo.as(null).get('/public-config'),
      await admin.get('/public-config'),
    );
    conform(
      'GET /site-settings',
      demo.as(null).get('/site-settings'),
      await admin.get('/site-settings'),
    );
    demo.as('priya');
    const made = await admin.backend.api.createWorkspace(
      `Run ${admin.signed.persona}`,
      // An address of its own for each run: lower-case letters, digits and hyphens.
      `run-${`${admin.signed.persona}-${Date.now().toString(36)}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 28)}`,
      TEST_DECLARATION,
    );
    if (!made.ok) {
      throw new Error(`No workspace: ${JSON.stringify(made)}`);
    }
    workspace = made.data.id;
    admin.signed.choose(workspace);

    boss = await join('boss', 'MANAGER');
    ratee = await join('ratee', 'MANAGER', boss.personId);
    peers = [];
    for (const name of ['p1', 'p2', 'p3']) {
      peers.push(await join(name, 'STAFF'));
    }
    reports = [];
    for (const name of ['r1', 'r2']) {
      reports.push(await join(name, 'STAFF', ratee.personId));
    }
    const session = await ratee.backend.api.session();
    expect(session.ok && session.data.memberships.length).toBe(1);

    conform('GET /users/me', demo.get('/users/me'), await admin.get('/users/me'));
    conform('GET /users', demo.get('/users'), await admin.get('/users'));
    conform(
      'GET /users/overview',
      demo.get('/users/overview'),
      await admin.get('/users/overview'),
    );
    conform(
      'GET /users/:userId',
      demo.get(`/users/${PEOPLE.kofi.id}`),
      await admin.get(`/users/${ratee.personId}`),
    );
  });

  it('keeps people and the organisation list', async () => {
    const extra = {
      username: `extra-${admin.signed.persona}`,
      displayName: 'Extra Example',
      email: `extra-${admin.signed.persona}@personas.orbit.test`,
      role: 'STAFF',
      managerId: null,
    };
    const shown = demo.post<Any>('/users', extra);
    const given = await admin.post<Any>('/users', extra);
    conform('POST /users', shown, given);
    const [theirs, ours] = [shown.data.person.id, given.data.person.id];
    // Several at once: only the platform does this, so its answer is held to the contract, not to the demonstration.
    const listed = [
      {
        displayName: 'Listed Manager',
        email: `listed-a-${admin.signed.persona}@personas.orbit.test`,
        role: 'MANAGER',
      },
      {
        displayName: 'Listed Staff',
        email: `listed-b-${admin.signed.persona}@personas.orbit.test`,
        role: 'STAFF',
        managerEmail: `LISTED-A-${admin.signed.persona}@personas.orbit.test`,
        jobTitle: 'Designer',
      },
    ];
    const several = await admin.post<Any>('/users/bulk', { people: listed });
    covered.add('POST /users/bulk');
    if (several.status >= 400) {
      faults.push(
        `POST /users/bulk: refused ${several.status} ${several.error?.code} ${JSON.stringify(several.error?.details ?? null)}`,
      );
    } else {
      expect(
        several.data.added.map((each: Any) => [each.displayName, each.role]),
      ).toEqual([
        ['Listed Manager', 'MANAGER'],
        ['Listed Staff', 'STAFF'],
      ]);
      expect(several.data.added[1].manager?.displayName).toBe('Listed Manager');
    }
    // A row the database refuses is told by its number, and nobody is added.
    const again = await admin.post<Any>('/users/bulk', {
      people: [{ ...listed[0], email: 'new-' + listed[0].email }, listed[1]],
    });
    expect(again.status).toBe(400);
    expect((again.error?.details as Any)?.rows?.[0]).toMatchObject({
      row: 1,
      path: 'email',
    });
    const change = (from: Any) => ({
      displayName: 'Extra Changed',
      expectedUpdatedAt: from.person.updatedAt,
    });
    conform(
      'PATCH /users/:userId',
      demo.call('PATCH', `/users/${theirs}`, change(shown.data)),
      await admin.patch(`/users/${ours}`, change(given.data)),
    );
    conform(
      'PUT /users/:userId/role',
      demo.put(`/users/${theirs}/role`, { role: 'MANAGER' }),
      await admin.put(`/users/${ours}/role`, { role: 'MANAGER' }),
    );
    conform(
      'POST /users/:userId/deactivate',
      demo.post(`/users/${theirs}/deactivate`),
      await admin.post(`/users/${ours}/deactivate`),
    );
    conform(
      'POST /users/:userId/reactivate',
      demo.post(`/users/${theirs}/reactivate`),
      await admin.post(`/users/${ours}/reactivate`),
    );

    // The structure is each organisation's own: the demonstration's sample has
    // three levels, the new workspace none until its founder says so. Each gets
    // a spare level, loses it again, and takes an entry at its own top level.
    demo.as('morgan');
    const shownLevels = demo.get<Any>('/organisation/structure');
    const givenLevels = await admin.get<Any>('/organisation/structure');
    conform('GET /organisation/structure', shownLevels, givenLevels);
    const withSpare = (held: Any) => ({
      levels: [
        ...(held.levels.length > 0
          ? held.levels.map(({ id, singular, plural }: Any) => ({ id, singular, plural }))
          : [{ id: null, singular: 'Division', plural: 'Divisions' }]),
        { id: null, singular: 'Spare', plural: 'Spares' },
      ],
      editCounter: held.editCounter,
    });
    const shownSpare = demo.put<Any>('/organisation/structure', withSpare(shownLevels.data));
    const givenSpare = await admin.put<Any>('/organisation/structure', withSpare(givenLevels.data));
    conform('PUT /organisation/structure', shownSpare, givenSpare);
    expect(givenSpare.data.levels.map((level: Any) => level.singular)).toEqual(['Division', 'Spare']);
    const dropped = (saved: Any) =>
      `/organisation/structure/levels/${saved.data.levels.at(-1).id}/remove`;
    const givenDropped = await admin.post<Any>(dropped(givenSpare), {
      editCounter: givenSpare.data.editCounter,
    });
    conform(
      'POST /organisation/structure/levels/:id/remove',
      demo.post(dropped(shownSpare), { editCounter: shownSpare.data.editCounter }),
      givenDropped,
    );
    expect(givenDropped.data.levels).toHaveLength(1);
    demo.as('priya');
    // The words reach every page through the site settings.
    expect((await admin.get<Any>('/site-settings')).data.structure.levels[0].singular).toBe('Division');

    const unit = { parentId: null, name: 'Harness', code: 'HRN' };
    const shownUnit = demo.post<Any>('/organisation/units', {
      ...unit,
      levelId: shownSpare.data.levels[0].id,
    });
    const givenUnit = await admin.post<Any>('/organisation/units', {
      ...unit,
      levelId: givenDropped.data.levels[0].id,
    });
    conform('POST /organisation/units', shownUnit, givenUnit);
    const renamed = { name: 'Harness two', code: 'HRN', isActive: true };
    conform(
      'PATCH /organisation/units/:id',
      demo.call('PATCH', `/organisation/units/${shownUnit.data.id}`, renamed),
      await admin.patch(`/organisation/units/${givenUnit.data.id}`, renamed),
    );
    conform(
      'GET /organisation/units',
      demo.get('/organisation/units'),
      await admin.get('/organisation/units'),
    );
    conform(
      'DELETE /organisation/units/:id',
      demo.delete(`/organisation/units/${shownUnit.data.id}`),
      await admin.delete(`/organisation/units/${givenUnit.data.id}`),
    );
  });

  let demoVersionId: string;

  it('writes a questionnaire and publishes it with the checksum of the text sent', async () => {
    const shown = demo.post<Any>('/surveys', { title: 'How we work' });
    const given = await admin.post<Any>('/surveys', { title: 'How we work' });
    conform('POST /surveys', shown, given);
    conform(
      'PUT /surveys/:surveyId/draft',
      demo.put(`/surveys/${shown.data.id}/draft`, draftOf(0)),
      await admin.put(`/surveys/${given.data.id}/draft`, draftOf(0)),
    );
    conform(
      'GET /surveys/:surveyId',
      demo.get(`/surveys/${shown.data.id}`),
      await admin.get(`/surveys/${given.data.id}`),
    );
    const shownVersion = demo.post<Any>(`/surveys/${shown.data.id}/publish`, {
      editCounter: 1,
    });
    // The operation itself refuses a checksum other than the engine's own.
    const givenVersion = await admin.post<Any>(
      `/surveys/${given.data.id}/publish`,
      { editCounter: 1 },
    );
    conform('POST /surveys/:surveyId/publish', shownVersion, givenVersion);
    versionId = dataOf(givenVersion).id;
    demoVersionId = shownVersion.data.id;
    expect(givenVersion.data.checksum).toMatch(/^[0-9a-f]{64}$/);
    expect(givenVersion.data.definition.sections[0].questions).toHaveLength(3);
    conform('GET /surveys', demo.get('/surveys'), await admin.get('/surveys'));
    conform(
      'GET /survey-versions/on-offer',
      demo.get('/survey-versions/on-offer'),
      await admin.get('/survey-versions/on-offer'),
    );
    conform(
      'GET /survey-versions/:versionId',
      demo.get(`/survey-versions/${demoVersionId}`),
      await admin.get(`/survey-versions/${versionId}`),
    );
  });

  let design: Any;
  let demoDesignId: string;

  it('makes a report design from the Reel and publishes it with the checksum of the text sent', async () => {
    conform(
      'GET /report-templates',
      demo.get('/report-templates'),
      await admin.get('/report-templates'),
    );
    const start = {
      name: 'Our reel',
      description: null,
      surveyId: null,
      copyFromVersionId: null,
      startFrom: 'REEL',
    };
    const shown = demo.post<Any>('/report-templates', start);
    const given = await admin.post<Any>('/report-templates', start);
    conform('POST /report-templates', shown, given);
    const id = dataOf(given).id;
    conform(
      'GET /report-templates/:templateId',
      demo.get(`/report-templates/${shown.data.id}`),
      await admin.get(`/report-templates/${id}`),
    );
    const preview = (from: Any) => ({
      definition: from.draft.definition,
      templateId: from.id,
      templateVersionId: null,
      source: { kind: 'EXAMPLE', example: 'FIVE_SECTIONS' },
    });
    conform(
      'POST /report-templates/preview',
      demo.post('/report-templates/preview', preview(shown.data)),
      await admin.post('/report-templates/preview', preview(given.data)),
    );
    const save = (from: Any) => ({
      editCounter: from.draft.editCounter,
      name: 'Our reel',
      description: 'The reel, ours',
      definition: from.draft.definition,
    });
    const shownSaved = demo.put<Any>(
      `/report-templates/${shown.data.id}/draft`,
      save(shown.data),
    );
    const givenSaved = await admin.put<Any>(
      `/report-templates/${id}/draft`,
      save(given.data),
    );
    conform('PUT /report-templates/:templateId/draft', shownSaved, givenSaved);
    expect(dataOf(givenSaved).draft.problems).toEqual([]);
    const shownVersion = demo.post<Any>(
      `/report-templates/${shown.data.id}/publish`,
      { editCounter: shownSaved.data.draft.editCounter },
    );
    const givenVersion = await admin.post<Any>(
      `/report-templates/${id}/publish`,
      { editCounter: givenSaved.data.draft.editCounter },
    );
    conform('POST /report-templates/:templateId/publish', shownVersion, givenVersion);
    const version = dataOf(givenVersion);
    expect(version.contentChecksum).toMatch(/^[0-9a-f]{64}$/);
    conform(
      'GET /report-templates/:templateId/versions/:versionId',
      demo.get(
        `/report-templates/${shown.data.id}/versions/${shownVersion.data.id}`,
      ),
      await admin.get(`/report-templates/${id}/versions/${version.id}`),
    );
    conform(
      'POST /report-templates/:templateId/draft',
      demo.post(`/report-templates/${shown.data.id}/draft`),
      await admin.post(`/report-templates/${id}/draft`),
    );
    design = version;
    demoDesignId = shownVersion.data.id;
  });

  it('sets a run up: reviewees, generated and added reviewers, readiness, activation', async () => {
    const run = (surveyVersionId: string) => ({
      name: 'Winter run',
      description: null,
      surveyVersionId,
      startDate: '2026-12-01',
      endDate: '2027-01-31',
      raterGroups: ['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'],
      minimum: 3,
      purpose: 'APPRAISAL',
    });
    const shown = demo.post<Any>('/cycles', run(demoVersionId));
    const given = await admin.post<Any>('/cycles', run(versionId));
    conform('POST /cycles', shown, given);
    cycleId = dataOf(given).id;
    const theirs = shown.data.id;
    demoCycleId = theirs;
    // A draft's purpose can still be changed; it is fixed once the run starts.
    conform(
      'PUT /cycles/:cycleId/purpose',
      demo.put(`/cycles/${theirs}/purpose`, { purpose: 'DEVELOPMENT' }),
      await admin.put(`/cycles/${cycleId}/purpose`, { purpose: 'DEVELOPMENT' }),
    );
    conform(
      'POST /cycles/:cycleId/ratees',
      demo.post(`/cycles/${theirs}/ratees`, { userIds: [PEOPLE.kofi.id] }),
      await admin.post(`/cycles/${cycleId}/ratees`, {
        userIds: [ratee.personId],
      }),
    );
    conform(
      'GET /cycles/:cycleId/ratees',
      demo.get(`/cycles/${theirs}/ratees`),
      await admin.get(`/cycles/${cycleId}/ratees`),
    );
    // Self, the manager and the two direct reports come from the reporting lines.
    const generated = await admin.post<Any>(
      `/cycles/${cycleId}/assignments/generate`,
    );
    conform(
      'POST /cycles/:cycleId/assignments/generate',
      demo.post(`/cycles/${theirs}/assignments/generate`),
      generated,
    );
    const peer = (raterId: string) => ({
      raterId,
      rateeId: ratee.personId,
      raterGroupType: 'PEER',
    });
    const added = await admin.post<Any>(
      `/cycles/${cycleId}/assignments`,
      peer(peers[0].personId),
    );
    conform(
      'POST /cycles/:cycleId/assignments',
      demo.post(`/cycles/${theirs}/assignments`, {
        raterId: PEOPLE.bao.id,
        rateeId: PEOPLE.kofi.id,
        raterGroupType: 'PEER',
      }),
      added,
    );
    // Taken away and added again: the list is as it was.
    const extra = await admin.post<Any>(
      `/cycles/${cycleId}/assignments`,
      peer(dataOf(await admin.get<Any>('/users/me')).id),
    );
    conform(
      'DELETE /cycles/:cycleId/assignments/:assignmentId',
      demo.delete(
        `/cycles/${theirs}/assignments/${demo.get<Any>(`/cycles/${theirs}/assignments`).data.items[0].id}`,
      ),
      await admin.delete(
        `/cycles/${cycleId}/assignments/${dataOf(extra).id}`,
      ),
    );
    for (const each of peers.slice(1)) {
      dataOf(
        await admin.post(`/cycles/${cycleId}/assignments`, peer(each.personId)),
      );
    }
    const listed = await admin.get<Any>(
      `/cycles/${cycleId}/assignments?pageSize=100`,
    );
    conform(
      'GET /cycles/:cycleId/assignments',
      demo.get(`/cycles/${CYCLES.draft.id}/assignments`),
      listed,
    );
    expect(dataOf(listed).total).toBe(7);
    conform('GET /cycles', demo.get('/cycles'), await admin.get('/cycles'));
    conform(
      'GET /cycles/:cycleId',
      demo.get(`/cycles/${CYCLES.draft.id}`),
      await admin.get(`/cycles/${cycleId}`),
    );
    // The design is bound while the run is a draft: it is fixed once the run starts.
    const bound = await admin.get<Any>(`/cycles/${cycleId}/report-template`);
    conform(
      'GET /cycles/:cycleId/report-template',
      demo.get(`/cycles/${CYCLES.draft.id}/report-template`),
      bound,
    );
    const theirBinding = demo.get<Any>(`/cycles/${CYCLES.draft.id}/report-template`);
    const rebound = await admin.put<Any>(`/cycles/${cycleId}/report-template`, {
      templateVersionId: design.id,
      expectedCurrentVersionId: dataOf(bound).templateVersionId,
      confirmedChangedQuestions: [],
    });
    conform(
      'PUT /cycles/:cycleId/report-template',
      demo.put(`/cycles/${CYCLES.draft.id}/report-template`, {
        templateVersionId: demoDesignId,
        expectedCurrentVersionId: theirBinding.data.templateVersionId,
        confirmedChangedQuestions: [],
      }),
      rebound,
    );
    expect(dataOf(rebound).templateVersionId).toBe(design.id);
    const readiness = await admin.get<Any>(`/cycles/${cycleId}/readiness`);
    conform(
      'GET /cycles/:cycleId/readiness',
      demo.get(`/cycles/${CYCLES.draft.id}/readiness`),
      readiness,
    );
    // Two direct reports are fewer than the minimum of three: said, and confirmed.
    const small = dataOf(readiness).smallGroups;
    expect(small.map((each: Any) => each.raterGroupType)).toEqual([
      'DIRECT_REPORT',
    ]);
    const demoReady = demo.get<Any>(`/cycles/${theirs}/readiness`);
    const confirmed = (from: Any) => ({
      confirmedSmallGroups: from.smallGroups.map((each: Any) => ({
        rateeId: each.ratee.id,
        raterGroupType: each.raterGroupType,
      })),
    });
    conform(
      'POST /cycles/:cycleId/activate',
      demo.post(`/cycles/${theirs}/activate`, confirmed(demoReady.data)),
      await admin.post(`/cycles/${cycleId}/activate`, confirmed(readiness.data)),
    );
  });

  it('has every reviewer answer and submit', async () => {
    let compared = false;
    // No answer is saved before the run's notice has been seen.
    const early = await ratee.get<Any>('/assignments/mine');
    const first = dataOf(early).items.find((each: Any) => each.kind === 'ASSIGNMENT');
    const unseen = await ratee.get<Any>(`/assignments/${first.assignment.id}`);
    const refused = await ratee.patch<Any>(
      `/assignments/${first.assignment.id}/answers`,
      { saveCounter: dataOf(unseen).saveCounter, answers: [] },
    );
    expect(refused.status).toBe(409);
    conform(
      'GET /cycles/:cycleId/notice',
      demo.get(`/cycles/${demoCycleId}/notice`),
      await ratee.get(`/cycles/${cycleId}/notice`),
    );
    conform(
      'POST /cycles/:cycleId/notice/seen',
      demo.post(`/cycles/${demoCycleId}/notice/seen`),
      await ratee.post(`/cycles/${cycleId}/notice/seen`),
    );
    for (const who of [ratee, boss, ...peers, ...reports]) {
      const seen = await who.post<Any>(`/cycles/${cycleId}/notice/seen`);
      expect(dataOf(seen).seenAt).toEqual(expect.any(String));
      const mine = await who.get<Any>('/assignments/mine');
      const entry = dataOf(mine).items.find(
        (each: Any) => each.kind === 'ASSIGNMENT',
      );
      const opened = await who.get<Any>(`/assignments/${entry.assignment.id}`);
      const questions = dataOf(opened).survey.sections[0].questions;
      const change = {
        saveCounter: opened.data.saveCounter,
        answers: [
          {
            questionId: questions[0].id,
            numericValue: who === ratee ? 5 : 4,
            textValue: null,
            selectedOptionIds: null,
          },
          {
            questionId: questions[1].id,
            numericValue: null,
            textValue: `Keep asking, says ${who.signed.persona}`,
            selectedOptionIds: null,
          },
        ],
      };
      const saved = await who.patch<Any>(
        `/assignments/${entry.assignment.id}/answers`,
        change,
      );
      const submitted = await who.post<Any>(
        `/assignments/${entry.assignment.id}/submit`,
        { saveCounter: dataOf(saved).saveCounter },
      );
      expect(dataOf(submitted).assignment.status).toBe('SUBMITTED');
      if (!compared) {
        compared = true;
        // Whoever in the demonstration has a single review still to answer.
        const pending = (each: Any) =>
          each.kind === 'ASSIGNMENT' && each.assignment.status !== 'SUBMITTED';
        const someone = (Object.keys(PEOPLE) as (keyof typeof PEOPLE)[]).find(
          (key) =>
            demo.as(key).get<Any>('/assignments/mine').data?.items?.some(pending),
        );
        const theirs = demo.as(someone ?? null);
        const listed = theirs.get<Any>('/assignments/mine');
        const first = listed.data.items.find(pending).assignment.id;
        const detail = theirs.get<Any>(`/assignments/${first}`);
        conform('GET /assignments/mine', listed, mine);
        conform('GET /assignments/:assignmentId', detail, opened);
        const rating = detail.data.survey.sections
          .flatMap((each: Any) => each.questions)
          .find((each: Any) => each.type === 'RATING');
        const theirSave = theirs.call<Any>(
          'PATCH',
          `/assignments/${first}/answers`,
          {
            saveCounter: detail.data.saveCounter,
            answers: [
              {
                questionId: rating.id,
                numericValue: rating.scale.max,
                textValue: null,
                selectedOptionIds: null,
              },
            ],
          },
        );
        conform('PATCH /assignments/:assignmentId/answers', theirSave, saved);
        // The demonstration's form has more required questions than one
        // answer fills, so its submission is refused: the summary a
        // submission answers with is held to the one its list gives.
        covered.add('POST /assignments/:assignmentId/submit');
        expect(Object.keys(submitted.data).sort()).toEqual([
          'assignment',
          'wasAlreadySubmitted',
        ]);
        const listedOne = listed.data.items.find(
          (each: Any) => each.kind === 'ASSIGNMENT',
        ).assignment;
        faults.push(
          ...shapeDifferences(listedOne, submitted.data.assignment)
            .filter((each) => each.endsWith('missing'))
            .map((each) => `POST /assignments/:assignmentId/submit: ${each}`),
        );
        demo.as('priya');
      }
    }
    conform(
      'GET /cycles/:cycleId/completion',
      demo.get(`/cycles/${CYCLES.active.id}/completion`),
      await admin.get(`/cycles/${cycleId}/completion`),
    );
    // The home page while a run is under way: the view of an active run.
    conform('GET /admin-home', demo.get('/admin-home'), await admin.get('/admin-home'));
  });

  it('closes the run, releases results, and the reviewee reads a report with a group withheld', async () => {
    conform(
      'POST /cycles/:cycleId/close',
      demo.post(`/cycles/${CYCLES.active.id}/close`),
      await admin.post(`/cycles/${cycleId}/close`),
    );
    conform(
      'GET /reports/cycles/:cycleId',
      demo.get(`/reports/cycles/${CYCLES.closed.id}`),
      await admin.get(`/reports/cycles/${cycleId}`),
    );
    conform(
      'POST /reports/cycles/:cycleId/recompute',
      demo.post(`/reports/cycles/${CYCLES.closed.id}/recompute`),
      await admin.post(`/reports/cycles/${cycleId}/recompute`),
    );
    conform(
      'GET /reports/cycles/:cycleId/ratees',
      demo.get(`/reports/cycles/${CYCLES.closed.id}/ratees`),
      await admin.get(`/reports/cycles/${cycleId}/ratees`),
    );
    conform(
      'POST /cycles/:cycleId/release-results',
      demo.post(`/cycles/${CYCLES.active.id}/release-results`),
      await admin.post(`/cycles/${cycleId}/release-results`),
    );
    conform(
      'GET /reports/mine',
      demo.as('kofi').get('/reports/mine'),
      await ratee.get('/reports/mine'),
    );
    conform(
      'GET /reports/team',
      demo.as('tomasz').get('/reports/team'),
      await boss.get('/reports/team'),
    );
    demo.as('priya');
    const theirReports = demo.get<Any>(
      `/reports/cycles/${CYCLES.closed.id}/ratees`,
    );
    const shown = demo.get<Any>(
      `/reports/cycles/${CYCLES.closed.id}/ratees/${theirReports.data.items[0].ratee.id}`,
    );
    const given = await ratee.get<Any>(
      `/reports/cycles/${cycleId}/ratees/${ratee.personId}`,
    );
    covered.add('GET /reports/cycles/:cycleId/ratees/:rateeId');
    const report = dataOf(given);
    // The same engine builds both: the top of the two reports is the same.
    expect(Object.keys(report).sort()).toEqual(Object.keys(shown.data).sort());

    // Three peers are shown; two direct reports are fewer than three and
    // arrive bare: no figure, no comment, only that the group is not shown.
    const text = JSON.stringify(report);
    const outcomes = Object.fromEntries(
      report.groups.map((each: Any) => [each.raterGroupType, each.outcome]),
    );
    console.log(`groups of the report: ${JSON.stringify(outcomes)}`);
    expect(outcomes['DIRECT_REPORT']).toBe('WITHHELD');
    expect(outcomes['PEER']).not.toBe('WITHHELD');
    expect(outcomes['PEER']).not.toBe('NO_RESPONSE');
    for (const each of peers) {
      expect(text).toContain(`Keep asking, says ${each.signed.persona}`);
    }
    for (const each of reports) {
      expect(text).not.toContain(each.signed.persona);
    }
    // Laid out with the design the run was bound to.
    expect(report.template.templateVersionId).toBe(design.id);
    expect(report.template.name).toBe('Our reel');
    // A peer may not read it.
    const refused = await peers[0].get(
      `/reports/cycles/${cycleId}/ratees/${ratee.personId}`,
    );
    expect([403, 404]).toContain(refused.status);
  });

  it('exports the run as a CSV file made in the browser', async () => {
    const shown = demo.post<Any>('/exports', {
      cycleId: CYCLES.closed.id,
      rateeId: null,
      format: 'CSV',
    });
    const given = await admin.post<Any>('/exports', {
      cycleId,
      rateeId: null,
      format: 'CSV',
    });
    conform('POST /exports', shown, given);
    conform(
      'GET /exports/:exportJobId',
      demo.get(`/exports/${shown.data.id}`),
      await admin.get(`/exports/${dataOf(given).id}`),
    );
    const file = await admin.post<Any>(`/exports/${given.data.id}/download`);
    covered.add('POST /exports/:exportJobId/download');
    expect(file.status).toBe(200);
    const csv = await (file.data as Blob).text();
    expect(csv.split('\n').length).toBeGreaterThan(2);
    expect(csv).toContain(ratee.signed.persona);
    for (const each of reports) {
      expect(csv).not.toContain(`says ${each.signed.persona}`);
    }
  });

  it('answers for the AI coach, which the operator has not switched on here', async () => {
    // The harness runs no model and holds no key. Whatever the operator's
    // switch is in this database, each route answers or is refused in the
    // coach's own way, and a turn is never a failure of the route.
    const off = (answered: Answered<Any>): boolean =>
      answered.status < 400 ||
      (answered.error?.details as Any)?.platformCode === 'COACH_OFF';
    demo.as('morgan');
    const settings = await admin.get<Any>('/coach/settings');
    conform('GET /coach/settings', demo.get('/coach/settings'), settings);
    const held = dataOf(settings);
    console.log(
      `the coach in the harness: available ${held.available}, allowed ${held.allowed}, on ${held.on}`,
    );
    expect(held.on).toBe(false);
    conform('GET /coach/meter', demo.get('/coach/meter'), await admin.get('/coach/meter'));

    // Switched on without the operator: refused as the coach being off, and nothing is kept.
    const saved = await admin.put<Any>('/coach/settings', {
      on: true,
      supportContact: 'People team',
      editCounter: held.editCounter,
    });
    covered.add('PUT /coach/settings');
    if (!held.available || !held.allowed) {
      expect(saved.status).toBe(403);
      expect((saved.error?.details as Any)?.platformCode).toBe('COACH_OFF');
      expect(dataOf(await admin.get<Any>('/coach/settings')).on).toBe(false);
    } else {
      expect(dataOf(saved).on).toBe(true);
      // Left as it was found.
      dataOf(
        await admin.put<Any>('/coach/settings', {
          on: false,
          supportContact: null,
          editCounter: dataOf(saved).editCounter,
        }),
      );
    }

    // A draft's own switch: off is always allowed, and on only where the organisation's is.
    const draft = dataOf(
      await admin.post<Any>('/cycles', {
        name: 'A draft for the coach',
        description: null,
        surveyVersionId: versionId,
        startDate: '2026-12-01',
        endDate: '2027-01-31',
        raterGroups: ['SELF', 'MANAGER'],
        purpose: 'DEVELOPMENT',
      }),
    );
    expect(draft.coach).toBe(false);
    const demoDraft = demo.as('priya').get<Any>(`/cycles/${CYCLES.draft.id}`).data.id;
    conform(
      'PUT /cycles/:cycleId/coach',
      demo.as('morgan').put(`/cycles/${demoDraft}/coach`, { on: false }),
      await admin.put(`/cycles/${draft.id}/coach`, { on: false }),
    );
    const refused = await admin.put<Any>(`/cycles/${draft.id}/coach`, { on: true });
    expect(refused.status).toBe(403);
    expect((refused.error?.details as Any)?.platformCode).toBe('COACH_OFF');
    const started = await admin.put<Any>(`/cycles/${cycleId}/coach`, { on: false });
    expect(started.error?.code).toBe('CYCLE_NOT_DRAFT');

    // The reader of a released report is told it is not offered, with nothing of the provider.
    const status = await ratee.get<Any>(`/coach/cycles/${cycleId}/status`);
    conform(
      'GET /coach/cycles/:cycleId/status',
      demo.as('kofi').get(`/coach/cycles/${CYCLES.closed.id}/status`),
      status,
    );
    expect(dataOf(status).offered).toBe(false);
    expect(dataOf(status).providerName ?? null).toBeNull();

    // A turn is data whatever happens: with no function to answer, the reason there is no reply.
    const turn = await ratee.post<Any>(`/coach/cycles/${cycleId}/turn`, {
      message: 'Why the gap?',
      choice: null,
      history: [],
    });
    covered.add('POST /coach/cycles/:cycleId/turn');
    expect(turn.status).toBe(200);
    expect(dataOf(turn).kind).toBe('REFUSED');
    expect(['COACH_OFF', 'COACH_UNAVAILABLE']).toContain(dataOf(turn).code);
    const shaped = await ratee.post<Any>(`/coach/cycles/${cycleId}/turn`, {
      message: 'x',
      choice: 'GAPS',
      history: [],
    });
    expect(dataOf(shaped)).toEqual({ kind: 'REFUSED', code: 'COACH_BAD_REQUEST' });

    const useful = await ratee.post<Any>(`/coach/cycles/${cycleId}/useful`, { useful: true });
    covered.add('POST /coach/cycles/:cycleId/useful');
    expect(off(useful)).toBe(true);
    demo.as('priya');
  });

  it('saves the site settings with a logo made small', async () => {
    const before = dataOf(await admin.get<Any>('/site-settings'));
    const theirs = demo.get<Any>('/site-settings').data;
    const body = (from: Any, dataUrl: string) => ({
      companyName: 'Harness Works',
      logo: { dataUrl },
      copyrightLine: from.copyrightLine,
      privacyPolicy: from.privacyPolicy.content,
      termsOfUse: from.termsOfUse.content,
      editCounter: from.editCounter,
    });
    const picture = `data:image/png;base64,${btoa(String.fromCharCode(...PIXEL))}`;
    const saved = await admin.put<Any>('/site-settings', body(before, picture));
    // In the demonstration the settings are the super administrator's.
    const owner = (Object.keys(PEOPLE) as (keyof typeof PEOPLE)[]).find(
      (key) => PEOPLE[key].role === 'SUPER_ADMIN',
    );
    conform(
      'PUT /site-settings',
      demo.as(owner ?? null).put('/site-settings', body(theirs, picture)),
      saved,
    );
    demo.as('priya');
    expect(dataOf(saved).companyName).toBe('Harness Works');
    // Drawn twice: the first drawing was over the limit.
    expect(saved.data.logo.byteSize).toBe(PIXEL.length);
    // Another session of the workspace reads the logo from the database.
    const read = dataOf(await ratee.get<Any>('/site-settings'));
    expect(read.logo.byteSize).toBe(PIXEL.length);
    expect(read.companyName).toBe('Harness Works');
  });

  it('refreshes once when the token is refused, and carries on', async () => {
    boss.signed.setAccessToken('not.a.token');
    expect((await boss.get('/users/me')).status).toBe(200);
    expect(boss.signed.seen).toEqual({ refreshes: 1, ended: false });
  });

  it('signs out, and what is asked afterwards is answered as nobody signed in', async () => {
    conform(
      'POST /auth/sign-out',
      demo.post('/auth/sign-out'),
      await peers[2].post('/auth/sign-out'),
    );
    expect((await peers[2].get('/users/me')).status).toBe(401);
    expect(peers[2].calls.at(-1)).not.toBe('me');
  });

  it('keeps the officer and the period, gives a member their data, and takes and answers a request', async () => {
    demo.as('priya');
    const shown = demo.get<Any>('/data-protection');
    const given = await admin.get<Any>('/data-protection');
    conform('GET /data-protection', shown, given);
    expect(dataOf(given).needsAgreement).toBe(false);
    const kept = (from: Any) => ({
      officer: { name: 'The officer', email: 'officer@orbit.test', phone: null },
      retentionMonths: 12,
      editCounter: from.editCounter,
    });
    // The officer, the period and the agreement are a super administrator's.
    demo.as('morgan');
    conform(
      'PUT /data-protection',
      demo.put('/data-protection', kept(shown.data)),
      await admin.put('/data-protection', kept(given.data)),
    );
    const accepted = {
      inSingapore: true,
      terms: TEST_DECLARATION.terms,
      dpa: TEST_DECLARATION.dpa,
    };
    conform(
      'POST /data-protection/agreement',
      demo.post('/data-protection/agreement', accepted),
      await admin.post('/data-protection/agreement', accepted),
    );
    const member = demo.as('ines');
    conform(
      'GET /data-protection/my-data',
      member.get('/data-protection/my-data'),
      await ratee.get('/data-protection/my-data'),
      ['organisation', 'person', 'answers', 'reports', 'requests', 'uses'],
    );
    const asked = { kind: 'ACCESS', text: 'A copy of what is held about me' };
    conform(
      'GET /data-protection/notices',
      member.get('/data-protection/notices'),
      await ratee.get('/data-protection/notices'),
    );
    const theirs = member.post<Any>('/data-protection/requests', asked);
    const ours = await ratee.post<Any>('/data-protection/requests', asked);
    conform('POST /data-protection/requests', theirs, ours);
    conform(
      'GET /data-protection/my-requests',
      member.get('/data-protection/my-requests'),
      await ratee.get('/data-protection/my-requests'),
    );
    demo.as('priya');
    conform(
      'GET /data-protection/requests',
      demo.get('/data-protection/requests'),
      await admin.get('/data-protection/requests'),
    );
    conform(
      'POST /data-protection/requests/:requestId/close',
      demo.post(`/data-protection/requests/${theirs.data.id}/close`, { outcome: 'DONE' }),
      await admin.post(`/data-protection/requests/${dataOf(ours).id}/close`, { outcome: 'DONE' }),
    );
  });

  it('answers every built route with the fields the demonstration answers with', () => {
    const built = (Object.keys(OPERATIONS) as RouteKey[]).filter(
      (key) => OPERATIONS[key] !== 'hidden',
    );
    expect(built.filter((key) => !covered.has(key))).toEqual([]);
    expect(faults).toEqual([]);
  });

  it('refuses what is hidden as not built, with no call', async () => {
    const before = admin.calls.length;
    const answered = await admin.get(
      `/surveys/${'01400000-0000-4000-8000-000000000001'}/images`,
    );
    expect(answered.status).toBe(501);
    expect(admin.calls.length).toBe(before);
    expect(() => matchRoute('GET', '/nowhere')).toThrow();
  });

  it('takes no more than 30 calls for any one request', () => {
    const counts = everyone().flatMap((each) => each.counts);
    const most = [...counts].sort((a, b) => b.calls - a.calls).slice(0, 5);
    console.log(
      `calls: ${counts.length} requests, ${counts.reduce((sum, each) => sum + each.calls, 0)} calls; most: ${most.map((each) => `${each.request} ${each.calls}`).join(', ')}`,
    );
    expect(most[0].calls).toBeLessThanOrEqual(30);
  });
});
