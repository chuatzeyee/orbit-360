import type {
  OfferedSurveyVersionSummary,
  Page,
  SaveSurveyDraftRequest,
  SurveyDetail,
  SurveyListPage,
  SurveyVersionDetail,
} from '@orbit360/contract';
import { surveyCanonical } from '@orbit360/engine';
import * as sample from '@orbit360/engine/sample';
import { PEOPLE, harness, type Harness } from '../testing/harness';

const SEEDED = sample.SAMPLE_SURVEY_ID;
const SEEDED_VERSION = sample.SAMPLE_SURVEY_VERSION_ID;
const NOTHING = '99999999-9999-4999-8999-999999999999';

const rating = (title: string) => ({
  type: 'RATING' as const,
  title,
  text: `How well does this person do: ${title}?`,
  selfText: null,
  category: 'Teamwork',
  isRequired: true,
  scale: { min: 1, max: 5, step: 1, minLabel: 'Rarely', maxLabel: 'Always' },
  ratingDisplay: 'NUMERIC' as const,
});

const draftOf = (
  editCounter: number,
  part: Partial<SaveSurveyDraftRequest> = {},
): SaveSurveyDraftRequest => ({
  editCounter,
  title: 'Pulse check',
  description: null,
  displayMode: 'SEQUENTIAL',
  sections: [
    {
      name: 'Day to day',
      description: null,
      questions: [
        rating('Listens'),
        {
          type: 'MCQ',
          title: 'Meetings',
          text: 'Which meetings help?',
          selfText: null,
          category: 'teamwork',
          isRequired: false,
          allowsMultiple: true,
          options: [{ text: 'Stand-up' }, { text: 'Review' }],
        },
        {
          type: 'TEXT',
          title: 'Anything else',
          text: 'What else should they know?',
          selfText: null,
          category: 'Comments',
          isRequired: false,
        },
      ],
    },
  ],
  ...part,
});

const created = (demo: Harness, title = 'Pulse check'): SurveyDetail =>
  demo.post<SurveyDetail>('/surveys', { title }).data;

describe('the list of questionnaires', () => {
  it('is for administrators only', () => {
    expect(harness().get('/surveys').status).toBe(401);
    expect(harness().as('tomasz').get('/surveys').error?.code).toBe(
      'FORBIDDEN',
    );
    expect(harness().as('tomasz').get(`/surveys/${SEEDED}`).status).toBe(403);
  });

  it('lists each with its counts, most recently changed first, and how many are drafts', () => {
    const demo = harness().as('priya');
    created(demo.at(new Date('2026-12-11T02:00:00.000Z')));
    const { data } = demo.get<SurveyListPage>('/surveys');
    expect(data).toMatchObject({ total: 2, draftTotal: 1, page: 1 });
    expect(data.items[0]).toMatchObject({
      title: 'Pulse check',
      status: 'DRAFT',
      hasDraft: true,
      latestVersionNumber: null,
      sectionCount: 0,
      questionCount: 0,
      editCounter: 0,
      updatedBy: { id: PEOPLE.priya.id },
    });
    expect(data.items[1]).toMatchObject({
      id: SEEDED,
      title: 'Working together',
      status: 'PUBLISHED',
      hasDraft: false,
      latestVersionNumber: 1,
      sectionCount: 4,
      questionCount: 21,
    });
  });

  it('filters by state, searches the title, sorts and refuses what it does not take', () => {
    const demo = harness().as('priya');
    created(demo);
    const titles = (query: string): string[] =>
      demo
        .get<SurveyListPage>(`/surveys?${query}`)
        .data.items.map(({ title }) => title);
    expect(titles('status=DRAFT')).toEqual(['Pulse check']);
    expect(titles('search=WORKING')).toEqual(['Working together']);
    expect(titles('sort=title')).toEqual(['Pulse check', 'Working together']);
    expect(
      demo.get<SurveyListPage>('/surveys?status=PUBLISHED').data.draftTotal,
    ).toBe(0);
    expect(demo.get('/surveys?status=OPEN').status).toBe(400);
    expect(demo.get('/surveys?sort=status').status).toBe(400);
  });
});

describe('a questionnaire', () => {
  it('is read with its frozen definition where it has no draft', () => {
    const { data } = harness()
      .as('priya')
      .get<SurveyDetail>(`/surveys/${SEEDED}`);
    expect(data).toMatchObject({
      id: SEEDED,
      status: 'PUBLISHED',
      hasDraft: false,
      editCounter: 1,
      latestVersion: {
        id: SEEDED_VERSION,
        title: 'Working together',
        versionNumber: 1,
      },
      isDraftUnchanged: false,
    });
    expect(data.definition).toEqual(sample.SAMPLE_QUESTIONNAIRE);
    expect(harness().as('priya').get(`/surveys/${NOTHING}`).error?.code).toBe(
      'NOT_FOUND',
    );
  });

  it('is created as an empty draft with a title no other has', () => {
    const demo = harness().as('priya');
    const { status, data } = demo.post<SurveyDetail>('/surveys', {
      title: '  Pulse check ',
      description: '  ',
    });
    expect(status).toBe(200);
    expect(data).toMatchObject({
      status: 'DRAFT',
      hasDraft: true,
      editCounter: 0,
      latestVersion: null,
      definition: {
        title: 'Pulse check',
        description: null,
        displayMode: 'SEQUENTIAL',
        sections: [],
      },
    });
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'SURVEY_CREATED',
      entityType: 'SURVEY',
      entityId: data.id,
      entityLabel: 'Pulse check',
    });
    expect(
      demo.post('/surveys', { title: 'working TOGETHER' }).error?.code,
    ).toBe('SURVEY_TITLE_TAKEN');
    expect(demo.post('/surveys', { title: ' ' }).status).toBe(400);
    expect(
      demo.post('/surveys', { title: 'A', displayMode: 'GRID' }).error?.details,
    ).toEqual({
      fields: [{ path: 'displayMode', message: expect.any(String) }],
    });
  });
});

describe('saving a draft', () => {
  it('stores the draft whole, gives new items identifiers and raises the edit counter', () => {
    const demo = harness().as('priya');
    const { id } = created(demo);
    const saved = demo.put<SurveyDetail>(`/surveys/${id}/draft`, draftOf(0));
    expect(saved.status).toBe(200);
    expect(saved.data.editCounter).toBe(1);
    const [section] = saved.data.definition.sections;
    expect(section.id).toEqual(expect.any(String));
    expect(section.questions.map(({ type }) => type)).toEqual([
      'RATING',
      'MCQ',
      'TEXT',
    ]);
    // A category keeps the one spelling first used for it.
    expect(section.questions[1].category).toBe('Teamwork');
    const mcq = section.questions[1];
    expect(mcq.type === 'MCQ' && mcq.options.map(({ text }) => text)).toEqual([
      'Stand-up',
      'Review',
    ]);
    expect(
      demo.get<SurveyListPage>('/surveys?status=DRAFT').data.items[0],
    ).toMatchObject({ sectionCount: 1, questionCount: 3, editCounter: 1 });
  });

  it('keeps the identifiers sent back and refuses one the stored draft does not hold', () => {
    const demo = harness().as('priya');
    const { id } = created(demo);
    const first = demo.put<SurveyDetail>(
      `/surveys/${id}/draft`,
      draftOf(0),
    ).data;
    const [section] = first.definition.sections;
    const again = demo.put<SurveyDetail>(`/surveys/${id}/draft`, {
      ...draftOf(1),
      sections: [
        {
          id: section.id,
          name: 'Every day',
          description: null,
          questions: [{ ...rating('Listens'), id: section.questions[0].id }],
        },
      ],
    });
    expect(again.data.definition.sections[0]).toMatchObject({
      id: section.id,
      name: 'Every day',
      questions: [{ id: section.questions[0].id }],
    });
    const unknown = demo.put(`/surveys/${id}/draft`, {
      ...draftOf(2),
      sections: [{ id: NOTHING, name: 'X', description: null, questions: [] }],
    });
    expect(unknown.status).toBe(400);
    expect(unknown.error?.details).toEqual({
      fields: [{ path: 'sections.0.id', message: expect.any(String) }],
    });
  });

  it('refuses a save made from a copy that has since changed, saying who changed it', () => {
    const demo = harness().as('priya');
    const { id } = created(demo);
    demo.put(`/surveys/${id}/draft`, draftOf(0));
    const stale = demo.as('morgan').put(`/surveys/${id}/draft`, draftOf(0));
    expect(stale.status).toBe(409);
    expect(stale.error).toMatchObject({
      code: 'SURVEY_CHANGED',
      details: {
        changedBy: { id: PEOPLE.priya.id },
        status: 'DRAFT',
        hasDraft: true,
        latestVersionNumber: null,
      },
    });
    expect(demo.get<SurveyDetail>(`/surveys/${id}`).data.editCounter).toBe(1);
  });

  it('refuses content that breaks a rule, naming each field by its path', () => {
    const demo = harness().as('priya');
    const { id } = created(demo);
    const broken = demo.put(`/surveys/${id}/draft`, {
      ...draftOf(0),
      sections: [
        {
          name: '',
          description: null,
          questions: [
            {
              ...rating('Listens'),
              scale: {
                min: 1,
                max: 12,
                step: 1,
                minLabel: null,
                maxLabel: null,
              },
            },
          ],
        },
      ],
    });
    expect(broken.status).toBe(400);
    expect(
      (broken.error?.details as { fields: { path: string }[] }).fields.map(
        ({ path }) => path,
      ),
    ).toEqual(['sections.0.name', 'sections.0.questions.0.scale.max']);
    expect(demo.get<SurveyDetail>(`/surveys/${id}`).data.editCounter).toBe(0);
  });

  it.each([
    [{ editCounter: -1 }, 'editCounter'],
    [{ title: 7 }, 'title'],
    [{ displayMode: 'GRID' }, 'displayMode'],
    [{ sections: 'none' }, 'sections'],
    [{ sections: [{ name: 'A', description: null }] }, 'sections.0.questions'],
    [
      {
        sections: [
          {
            name: 'A',
            description: null,
            questions: [{ ...rating('Q'), type: 'SLIDER' }],
          },
        ],
      },
      'sections.0.questions.0.type',
    ],
    [{ colour: 'red' }, 'colour'],
  ])('refuses a body of the wrong shape: %o', (part, field) => {
    const demo = harness().as('priya');
    const { id } = created(demo);
    const { status, error } = demo.put(`/surveys/${id}/draft`, {
      ...draftOf(0),
      ...part,
    });
    expect(status).toBe(400);
    expect(
      (error?.details as { fields: { path: string }[] }).fields.map(
        ({ path }) => path,
      ),
    ).toContain(field);
  });

  it('refuses a title another questionnaire has, and a questionnaire with no draft', () => {
    const demo = harness().as('priya');
    const { id } = created(demo);
    expect(
      demo.put(
        `/surveys/${id}/draft`,
        draftOf(0, { title: 'Working together' }),
      ).error?.code,
    ).toBe('SURVEY_TITLE_TAKEN');
    const noDraft = demo.put(`/surveys/${SEEDED}/draft`, draftOf(1));
    expect(noDraft.error).toMatchObject({
      code: 'SURVEY_NO_DRAFT',
      details: { status: 'PUBLISHED' },
    });
    expect(demo.put(`/surveys/${NOTHING}/draft`, draftOf(0)).error?.code).toBe(
      'NOT_FOUND',
    );
  });
});

describe('publishing', () => {
  it('freezes the draft as a version with its checksum, and leaves no draft', () => {
    const demo = harness().as('priya');
    const { id } = created(demo);
    const draft = demo.put<SurveyDetail>(
      `/surveys/${id}/draft`,
      draftOf(0),
    ).data;
    const { status, data } = demo.post<SurveyVersionDetail>(
      `/surveys/${id}/publish`,
      { editCounter: 1 },
    );
    expect(status).toBe(200);
    expect(data).toMatchObject({
      surveyId: id,
      versionNumber: 1,
      checksum: surveyCanonical.checksumOf(draft.definition),
      publishedBy: { id: PEOPLE.priya.id },
      offer: { isOnOffer: true, isSurveyArchived: false, isWithdrawn: false },
      withdrawnAt: null,
      surveyEditCounter: 2,
    });
    expect(data.checksum).toMatch(/^[0-9a-f]{64}$/);
    expect(data.definition).toEqual(draft.definition);
    const after = demo.get<SurveyDetail>(`/surveys/${id}`).data;
    expect(after).toMatchObject({
      status: 'PUBLISHED',
      hasDraft: false,
      editCounter: 2,
      latestVersion: { id: data.id, versionNumber: 1, title: 'Pulse check' },
    });
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'SURVEY_PUBLISHED',
      entityId: id,
      facts: { versionNumber: 1, checksum: data.checksum, questionCount: 3 },
    });
    expect(
      demo.get<SurveyVersionDetail>(`/survey-versions/${data.id}`).data,
    ).toEqual(data);
  });

  it('refuses a draft that is not complete, saying why', () => {
    const demo = harness().as('priya');
    const { id } = created(demo);
    const empty = demo.post(`/surveys/${id}/publish`, { editCounter: 0 });
    expect(empty.status).toBe(409);
    expect(empty.error).toMatchObject({
      code: 'SURVEY_NOT_COMPLETE',
      details: { reasons: ['NO_SECTION'], emptySectionIds: [] },
    });
    const saved = demo.put<SurveyDetail>(
      `/surveys/${id}/draft`,
      draftOf(0, {
        sections: [{ name: 'Empty', description: null, questions: [] }],
      }),
    ).data;
    expect(
      demo.post(`/surveys/${id}/publish`, { editCounter: 1 }).error?.details,
    ).toMatchObject({
      reasons: ['SECTION_WITHOUT_QUESTION'],
      emptySectionIds: [saved.definition.sections[0].id],
    });
    // A refused publication changes nothing, the edit counter included.
    expect(demo.get<SurveyDetail>(`/surveys/${id}`).data.editCounter).toBe(1);
  });

  it('refuses a stale copy, and a questionnaire with no draft to publish', () => {
    const demo = harness().as('priya');
    const { id } = created(demo);
    demo.put(`/surveys/${id}/draft`, draftOf(0));
    expect(
      demo.post(`/surveys/${id}/publish`, { editCounter: 0 }).error?.code,
    ).toBe('SURVEY_CHANGED');
    expect(
      demo.post(`/surveys/${SEEDED}/publish`, { editCounter: 1 }).error,
    ).toMatchObject({
      code: 'SURVEY_TRANSITION_NOT_ALLOWED',
      details: {
        status: 'PUBLISHED',
        hasDraft: false,
        latestVersionNumber: 1,
        isVersionWithdrawn: null,
      },
    });
    expect(demo.post(`/surveys/${id}/publish`, {}).status).toBe(400);
  });
});

describe('versions', () => {
  it('offers the versions a new cycle may be bound to, by title', () => {
    const demo = harness().as('priya');
    const { id } = created(demo, 'A pulse check');
    demo.put(`/surveys/${id}/draft`, draftOf(0, { title: 'A pulse check' }));
    demo.post(`/surveys/${id}/publish`, { editCounter: 1 });
    const { data } = demo.get<Page<OfferedSurveyVersionSummary>>(
      '/survey-versions/on-offer',
    );
    expect(data.total).toBe(2);
    expect(data.items.map(({ title }) => title)).toEqual([
      'A pulse check',
      'Working together',
    ]);
    expect(data.items[1]).toEqual({
      id: SEEDED_VERSION,
      title: 'Working together',
      versionNumber: 1,
      publishedAt: expect.any(String),
    });
    expect(
      demo.get<Page<OfferedSurveyVersionSummary>>(
        '/survey-versions/on-offer?pageSize=1&page=2',
      ).data.items,
    ).toHaveLength(1);
    expect(demo.get('/survey-versions/on-offer?search=a').status).toBe(400);
  });

  it('leaves out a withdrawn version and those of an archived questionnaire', () => {
    const demo = harness().as('priya');
    demo.backend.store.apply((state) => {
      state.surveyVersions = state.surveyVersions.map((version) => ({
        ...version,
        withdrawnAt: version.publishedAt,
      }));
    });
    expect(
      demo.get<Page<OfferedSurveyVersionSummary>>('/survey-versions/on-offer')
        .data.total,
    ).toBe(0);
    expect(
      demo.get<SurveyVersionDetail>(`/survey-versions/${SEEDED_VERSION}`).data
        .offer,
    ).toEqual({ isOnOffer: false, isSurveyArchived: false, isWithdrawn: true });
  });

  it('reads one version in full, and answers NOT_FOUND for none', () => {
    const demo = harness().as('priya');
    const { data } = demo.get<SurveyVersionDetail>(
      `/survey-versions/${SEEDED_VERSION}`,
    );
    expect(data).toMatchObject({
      id: SEEDED_VERSION,
      surveyId: SEEDED,
      versionNumber: 1,
      checksum: surveyCanonical.checksumOf(sample.SAMPLE_QUESTIONNAIRE),
      surveyEditCounter: 1,
    });
    expect(data.definition).toEqual(sample.SAMPLE_QUESTIONNAIRE);
    expect(demo.get(`/survey-versions/${NOTHING}`).error?.code).toBe(
      'NOT_FOUND',
    );
  });
});
