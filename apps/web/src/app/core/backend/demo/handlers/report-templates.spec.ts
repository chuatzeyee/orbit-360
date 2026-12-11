import {
  REEL_REPORT_TEMPLATE_ID,
  STANDARD_REPORT_TEMPLATE_ID,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  type Page,
  type ReportTemplateDetail,
  type ReportTemplateSummary,
  type ReportTemplateVersionDetail,
} from '@orbit360/contract';
import { reportTemplateStandardTemplate } from '@orbit360/engine';
import * as sample from '@orbit360/engine/sample';
import { PEOPLE, harness, type Harness } from '../testing/harness';
import {
  STANDARD,
  SURVEY,
  NOBODY,
  TEMPLATES,
  RETITLED,
  admin,
  created,
  draftOf,
  reworded,
  commentsTitleOf,
  incomplete,
  published,
} from '../testing/report-templates';

describe('the list of report templates', () => {
  it('is for administrators', () => {
    expect(harness().get(TEMPLATES).error?.code).toBe('UNAUTHENTICATED');
    expect(harness().as('kofi').get(TEMPLATES).error?.code).toBe('FORBIDDEN');
    expect(harness().as('helena').get(TEMPLATES).error?.code).toBe('FORBIDDEN');
    expect(harness().as('morgan').get(TEMPLATES).status).toBe(200);
  });

  it('begins with the standard template and the reel, each published once, the reel bound to every seeded cycle', () => {
    const { data } = admin().get<Page<ReportTemplateSummary>>(TEMPLATES);
    expect(data).toMatchObject({ total: 2, page: 1, pageSize: 20 });
    expect(data.items[1]).toMatchObject({
      id: REEL_REPORT_TEMPLATE_ID,
      name: 'Reel',
      scope: 'GENERAL',
      survey: null,
      isStandard: false,
      state: 'PUBLISHED',
      latestVersionNumber: 1,
      hasDraft: false,
      boundCycleCount: 3,
    });
    expect(data.items[0]).toMatchObject({
      id: STANDARD_REPORT_TEMPLATE_ID,
      description: null,
      scope: 'GENERAL',
      survey: null,
      isStandard: true,
      state: 'PUBLISHED',
      latestVersionNumber: 1,
      hasDraft: false,
      boundCycleCount: 0,
    });
  });

  it('lists the standard first, then the reel, then by name, and searches the name', () => {
    const demo = admin();
    created(demo, 'Zebra report');
    created(demo, 'alpha report');
    const names = (address: string) =>
      demo
        .get<Page<ReportTemplateSummary>>(address)
        .data.items.map(({ name }) => name);
    expect(names(TEMPLATES).slice(1)).toEqual([
      'Reel',
      'alpha report',
      'Zebra report',
    ]);
    expect(names(TEMPLATES)[0]).toBe(
      admin().get<Page<ReportTemplateSummary>>(TEMPLATES).data.items[0].name,
    );
    expect(names(`${TEMPLATES}?search=ZEBRA`)).toEqual(['Zebra report']);
    expect(names(`${TEMPLATES}?page=2&pageSize=3`)).toEqual(['Zebra report']);
  });

  it('says a new template is for its questionnaire, never published, with a draft', () => {
    const demo = admin();
    const { id } = created(demo);
    const row = demo
      .get<Page<ReportTemplateSummary>>(TEMPLATES)
      .data.items.find((each) => each.id === id);
    expect(row).toMatchObject({
      name: 'Team report',
      scope: 'SURVEY',
      survey: { id: SURVEY, title: 'Working together' },
      isStandard: false,
      state: 'NEVER_PUBLISHED',
      latestVersionNumber: null,
      hasDraft: true,
      boundCycleCount: 0,
    });
  });

  it('refuses a parameter it does not take, and a page size beyond the most', () => {
    expect(admin().get(`${TEMPLATES}?colour=blue`).error?.code).toBe(
      'VALIDATION_FAILED',
    );
    expect(admin().get(`${TEMPLATES}?pageSize=101`).error?.code).toBe(
      'VALIDATION_FAILED',
    );
    expect(admin().get(`${TEMPLATES}?includeArchived=true`).status).toBe(200);
  });
});

describe('reading a template and a version', () => {
  it('gives the standard with no draft and its one version, published by nobody', () => {
    const { data } = admin().get<ReportTemplateDetail>(
      `${TEMPLATES}/${STANDARD_REPORT_TEMPLATE_ID}`,
    );
    expect(data.draft).toBeNull();
    expect(data.createdBy).toBeNull();
    expect(data.versions).toHaveLength(1);
    expect(data.versions[0]).toMatchObject({
      id: STANDARD_REPORT_TEMPLATE_VERSION_ID,
      versionNumber: 1,
      publishedBy: null,
      onOffer: true,
      contentChecksum:
        reportTemplateStandardTemplate.STANDARD_REPORT_TEMPLATE_CHECKSUM,
    });
  });

  it('gives a version its definition as stored', () => {
    const { data } = admin().get<ReportTemplateVersionDetail>(
      `${TEMPLATES}/${STANDARD_REPORT_TEMPLATE_ID}/versions/${STANDARD_REPORT_TEMPLATE_VERSION_ID}`,
    );
    expect(data.definition).toEqual(STANDARD);
    expect(data).toMatchObject({
      templateId: STANDARD_REPORT_TEMPLATE_ID,
      copyrightLine: null,
      checkedAgainstSurveyVersionId: null,
    });
  });

  it('says there is no such template, and no such version of this template', () => {
    const demo = admin();
    expect(demo.get(`${TEMPLATES}/${NOBODY}`).error?.code).toBe(
      'REPORT_TEMPLATE_NOT_FOUND',
    );
    const other = created(demo);
    expect(
      demo.get(
        `${TEMPLATES}/${other.id}/versions/${STANDARD_REPORT_TEMPLATE_VERSION_ID}`,
      ).error?.code,
    ).toBe('REPORT_TEMPLATE_NOT_FOUND');
    expect(demo.get(`${TEMPLATES}/not-an-id`).error?.code).toBe(
      'VALIDATION_FAILED',
    );
  });
});

describe('creating a template', () => {
  it('copies the standard into a draft that can be published, and says who made it', () => {
    const demo = admin();
    const template = created(demo);
    expect(template.draft).toMatchObject({
      editCounter: 0,
      copyrightLine: null,
      problems: [],
    });
    expect(draftOf(template)).toEqual({ ...STANDARD, copyrightLine: null });
    expect(template.createdBy).toEqual({
      id: PEOPLE.priya.id,
      displayName: 'Priya Castellan',
    });
    expect(template.versions).toEqual([]);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'REPORT_TEMPLATE_CREATED',
      entityType: 'REPORT_TEMPLATE',
      entityId: template.id,
      entityLabel: 'Team report',
    });
  });

  it('copies a published version when one is named', () => {
    const demo = admin();
    const version = published(demo);
    const copy = demo.post<ReportTemplateDetail>(TEMPLATES, {
      name: 'A copy',
      description: 'Copied from the team report',
      surveyId: SURVEY,
      copyFromVersionId: version.id,
    }).data;
    expect(commentsTitleOf(draftOf(copy))).toBe(RETITLED);
    expect(copy.description).toBe('Copied from the team report');
  });

  it('refuses a name another template has, whatever its letter case, the standard’s among them', () => {
    const demo = admin();
    created(demo, 'Team report');
    const again = (name: string) =>
      demo.post(TEMPLATES, {
        name,
        description: null,
        surveyId: SURVEY,
        copyFromVersionId: null,
      });
    expect(again('  team REPORT ').status).toBe(409);
    expect(again('team report').error?.code).toBe('REPORT_TEMPLATE_NAME_TAKEN');
    const standard = demo.get<ReportTemplateDetail>(
      `${TEMPLATES}/${STANDARD_REPORT_TEMPLATE_ID}`,
    ).data.name;
    expect(again(standard.toUpperCase()).error?.code).toBe(
      'REPORT_TEMPLATE_NAME_TAKEN',
    );
  });

  it('refuses a body that is not whole, a questionnaire that does not exist and a version that does not', () => {
    const demo = admin();
    const body = {
      name: 'New',
      description: null,
      surveyId: SURVEY,
      copyFromVersionId: null,
    };
    expect(demo.post(TEMPLATES, { ...body, name: '   ' }).error?.code).toBe(
      'VALIDATION_FAILED',
    );
    expect(
      demo.post(TEMPLATES, { ...body, name: 'a'.repeat(201) }).error?.code,
    ).toBe('VALIDATION_FAILED');
    expect(
      demo.post(TEMPLATES, { ...body, scope: 'GENERAL' }).error?.code,
    ).toBe('VALIDATION_FAILED');
    expect(
      demo.post(TEMPLATES, { name: 'New', surveyId: SURVEY }).error?.code,
    ).toBe('VALIDATION_FAILED');
    expect(
      demo.post(TEMPLATES, { ...body, surveyId: NOBODY }).error,
    ).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { fields: [{ path: 'surveyId' }] },
    });
    expect(
      demo.post(TEMPLATES, { ...body, copyFromVersionId: NOBODY }).error?.code,
    ).toBe('REPORT_TEMPLATE_NOT_FOUND');
    expect(demo.get<Page<ReportTemplateSummary>>(TEMPLATES).data.total).toBe(2);
  });
});

describe('saving a draft', () => {
  const save = (
    demo: Harness,
    template: ReportTemplateDetail,
    over: Record<string, unknown> = {},
  ) =>
    demo.put<ReportTemplateDetail>(`${TEMPLATES}/${template.id}/draft`, {
      editCounter: template.draft?.editCounter,
      name: template.name,
      description: template.description,
      definition: draftOf(template),
      ...over,
    });

  it('replaces the draft whole with its name and description, and moves the edit token on', () => {
    const demo = admin();
    const template = created(demo);
    const before = demo.backend.store.read().auditEntries.length;
    const { status, data } = save(demo, template, {
      name: '  Renamed report ',
      description: 'For the team',
      definition: reworded(draftOf(template)),
    });
    expect(status).toBe(200);
    expect(data).toMatchObject({
      name: 'Renamed report',
      description: 'For the team',
      hasDraft: true,
    });
    expect(data.draft?.editCounter).toBe(1);
    expect(commentsTitleOf(data.draft?.definition)).toBe(RETITLED);
    // A save is not an audited action.
    expect(demo.backend.store.read().auditEntries).toHaveLength(before);
  });

  it('keeps a draft that cannot be published yet, and lists what stands in its way', () => {
    const demo = admin();
    const template = created(demo);
    const { status, data } = save(demo, template, {
      definition: incomplete(draftOf(template)),
    });
    expect(status).toBe(200);
    expect(data.draft?.problems.length).toBeGreaterThan(0);
  });

  it('refuses a save made from an earlier edit token, and keeps the first', () => {
    const demo = admin();
    const template = created(demo);
    save(demo, template, { name: 'First' });
    const second = save(demo, template, { name: 'Second' });
    expect(second.status).toBe(409);
    expect(second.error?.code).toBe('REPORT_TEMPLATE_STALE');
    expect(
      demo.get<ReportTemplateDetail>(`${TEMPLATES}/${template.id}`).data.name,
    ).toBe('First');
  });

  it('refuses a definition the schema does not accept, naming each fault under the definition', () => {
    const demo = admin();
    const template = created(demo);
    const answer = save(demo, template, {
      definition: { ...draftOf(template), schemaVersion: 2, extra: true },
    });
    expect(answer.status).toBe(400);
    const paths = (
      answer.error?.details as { fields: { path: string }[] }
    ).fields.map(({ path }) => path);
    expect(paths.length).toBeGreaterThan(0);
    expect(
      paths.every(
        (path) => path === 'definition' || path.startsWith('definition.'),
      ),
    ).toBe(true);
    expect(
      demo.get<ReportTemplateDetail>(`${TEMPLATES}/${template.id}`).data.draft
        ?.editCounter,
    ).toBe(0);
  });

  it('refuses any change of the standard, a name another template has, and a template that does not exist', () => {
    const demo = admin();
    const template = created(demo);
    created(demo, 'Other report');
    const body = {
      editCounter: 0,
      name: 'X',
      description: null,
      definition: draftOf(template),
    };
    expect(
      demo.put(`${TEMPLATES}/${STANDARD_REPORT_TEMPLATE_ID}/draft`, body).error
        ?.code,
    ).toBe('REPORT_TEMPLATE_READ_ONLY');
    expect(demo.put(`${TEMPLATES}/${NOBODY}/draft`, body).error?.code).toBe(
      'REPORT_TEMPLATE_NOT_FOUND',
    );
    expect(save(demo, template, { name: 'other REPORT' }).error?.code).toBe(
      'REPORT_TEMPLATE_NAME_TAKEN',
    );
    // Its own name is not another's.
    expect(save(demo, template, { name: 'team report' }).status).toBe(200);
  });

  it('is for administrators', () => {
    const demo = admin();
    const template = created(demo);
    expect(save(demo.as('kofi'), template).error?.code).toBe('FORBIDDEN');
  });
});

describe('publishing a draft', () => {
  it('freezes the draft as the next version, checked against the questionnaire’s latest version', () => {
    const demo = admin();
    const version = published(demo);
    expect(version).toMatchObject({
      versionNumber: 1,
      templateName: 'Team report',
      publishedBy: { id: PEOPLE.priya.id },
      onOffer: true,
      checkedAgainstSurveyVersionId: sample.SAMPLE_SURVEY_VERSION_ID,
    });
    expect(version.contentChecksum).toMatch(/^[0-9a-f]{64}$/);
    expect(commentsTitleOf(version.definition)).toBe(RETITLED);
    const template = demo.get<ReportTemplateDetail>(
      `${TEMPLATES}/${version.templateId}`,
    ).data;
    expect(template).toMatchObject({
      state: 'PUBLISHED',
      latestVersionNumber: 1,
      hasDraft: false,
      draft: null,
    });
    expect(template.versions.map(({ id }) => id)).toEqual([version.id]);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'REPORT_TEMPLATE_PUBLISHED',
      entityType: 'REPORT_TEMPLATE',
      entityId: version.templateId,
    });
  });

  it('refuses a draft that breaks a rule, listing every problem, and publishes nothing', () => {
    const demo = admin();
    const template = created(demo);
    const saved = demo.put<ReportTemplateDetail>(
      `${TEMPLATES}/${template.id}/draft`,
      {
        editCounter: 0,
        name: template.name,
        description: null,
        definition: incomplete(draftOf(template)),
      },
    ).data;
    const answer = demo.post(`${TEMPLATES}/${template.id}/publish`, {
      editCounter: saved.draft?.editCounter,
    });
    expect(answer.status).toBe(422);
    expect(answer.error?.code).toBe('REPORT_TEMPLATE_INCOMPLETE');
    expect((answer.error?.details as { problems: unknown[] }).problems).toEqual(
      saved.draft?.problems,
    );
    const after = demo.get<ReportTemplateDetail>(
      `${TEMPLATES}/${template.id}`,
    ).data;
    expect(after.versions).toEqual([]);
    // A refusal changes nothing, the edit token included.
    expect(after.draft?.editCounter).toBe(saved.draft?.editCounter);
  });

  it('refuses an earlier edit token, the standard, a template without a draft, and one that does not exist', () => {
    const demo = admin();
    const template = created(demo);
    const publish = (id: string, editCounter: unknown) =>
      demo.post(`${TEMPLATES}/${id}/publish`, { editCounter });
    expect(publish(template.id, 7).error?.code).toBe('REPORT_TEMPLATE_STALE');
    expect(publish(template.id, '0').error?.code).toBe('VALIDATION_FAILED');
    expect(publish(STANDARD_REPORT_TEMPLATE_ID, 0).error?.code).toBe(
      'REPORT_TEMPLATE_READ_ONLY',
    );
    expect(publish(NOBODY, 0).error?.code).toBe('REPORT_TEMPLATE_NOT_FOUND');
    expect(publish(template.id, 0).status).toBe(200);
    expect(publish(template.id, 1).error?.code).toBe('CONFLICT');
  });
});

describe('starting a new draft', () => {
  it('copies the latest version into a draft, which publishes as the next version', () => {
    const demo = admin();
    const version = published(demo);
    const started = demo.post<ReportTemplateDetail>(
      `${TEMPLATES}/${version.templateId}/draft`,
      null,
    );
    expect(started.status).toBe(200);
    expect(started.data.draft?.definition).toEqual(version.definition);
    expect(started.data).toMatchObject({ hasDraft: true, state: 'PUBLISHED' });
    const second = demo.post<ReportTemplateVersionDetail>(
      `${TEMPLATES}/${version.templateId}/publish`,
      {
        editCounter: started.data.draft?.editCounter,
      },
    );
    expect(second.data.versionNumber).toBe(2);
    expect(
      demo
        .get<ReportTemplateDetail>(`${TEMPLATES}/${version.templateId}`)
        .data.versions.map((each) => each.versionNumber),
    ).toEqual([2, 1]);
  });

  it('refuses where there is a draft already, for the standard, and for no such template', () => {
    const demo = admin();
    const template = created(demo);
    expect(
      demo.post(`${TEMPLATES}/${template.id}/draft`, null).error?.code,
    ).toBe('CONFLICT');
    expect(
      demo.post(`${TEMPLATES}/${STANDARD_REPORT_TEMPLATE_ID}/draft`, null).error
        ?.code,
    ).toBe('REPORT_TEMPLATE_READ_ONLY');
    expect(demo.post(`${TEMPLATES}/${NOBODY}/draft`, null).error?.code).toBe(
      'REPORT_TEMPLATE_NOT_FOUND',
    );
  });
});
