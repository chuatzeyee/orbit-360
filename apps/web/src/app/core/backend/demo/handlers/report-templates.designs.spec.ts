import {
  REEL_REPORT_TEMPLATE_ID,
  REEL_REPORT_TEMPLATE_VERSION_ID,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  type CycleReportTemplateBinding,
  type RateeReportDetail,
  type ReportDesign,
  type ReportPreview,
  type ReportTemplateDetail,
  type ReportTemplateVersionDetail,
} from '@orbit360/contract';
import {
  reportDesignDefaultsBlankDesign,
  reportDesignDefaultsReelDesign,
  reportDesignDefaultsStandardDesign,
} from '@orbit360/engine';
import { CYCLES, PEOPLE } from '../testing/harness';
import { SURVEY, TEMPLATES, admin } from '../testing/report-templates';
import type { Harness } from '../testing/harness';

const { REEL_REPORT_DESIGN, REEL_REPORT_DESIGN_CHECKSUM } =
  reportDesignDefaultsReelDesign;
const { BLANK_REPORT_DESIGN } = reportDesignDefaultsBlankDesign;
const { STANDARD_REPORT_DESIGN } = reportDesignDefaultsStandardDesign;

const REEL = `${TEMPLATES}/${REEL_REPORT_TEMPLATE_ID}`;

/** A template begun from a starting design, for the questionnaire or for any. */
function started(
  demo: Harness,
  startFrom: 'REEL' | 'STANDARD' | 'BLANK',
  surveyId: string | null = null,
  name = 'A designed report',
): ReportTemplateDetail {
  const answer = demo.post<ReportTemplateDetail>(TEMPLATES, {
    name,
    description: null,
    surveyId,
    copyFromVersionId: null,
    startFrom,
  });
  if (answer.status !== 200) {
    throw new Error(`Not created: ${answer.error?.code}`);
  }
  return answer.data;
}

const designOf = (template: ReportTemplateDetail): ReportDesign => {
  const definition = template.draft?.definition;
  if (definition?.schemaVersion !== 2) {
    throw new Error('The draft is not a design.');
  }
  return definition;
};

const save = (
  demo: Harness,
  template: ReportTemplateDetail,
  definition: unknown,
) =>
  demo.put<ReportTemplateDetail>(`${TEMPLATES}/${template.id}/draft`, {
    editCounter: template.draft?.editCounter,
    name: template.name,
    description: null,
    definition,
  });

const publish = (demo: Harness, template: ReportTemplateDetail) =>
  demo.post<ReportTemplateVersionDetail>(
    `${TEMPLATES}/${template.id}/publish`,
    { editCounter: template.draft?.editCounter },
  );

describe('the reel, as the demonstration begins with it', () => {
  it('is a design with one version, with the checksum the engine writes out', () => {
    const demo = admin();
    const { data } = demo.get<ReportTemplateDetail>(REEL);
    expect(data).toMatchObject({ name: 'Reel', draft: null, scope: 'GENERAL' });
    expect(data.versions).toMatchObject([
      {
        id: REEL_REPORT_TEMPLATE_VERSION_ID,
        versionNumber: 1,
        onOffer: true,
        contentChecksum: REEL_REPORT_DESIGN_CHECKSUM,
      },
    ]);
    const version = demo.get<ReportTemplateVersionDetail>(
      `${REEL}/versions/${REEL_REPORT_TEMPLATE_VERSION_ID}`,
    ).data;
    expect(version.definition).toEqual(REEL_REPORT_DESIGN);
    expect(version.definition.schemaVersion).toBe(2);
  });

  it('is read and copied, never changed', () => {
    const demo = admin();
    expect(demo.post(`${REEL}/draft`).error?.code).toBe(
      'REPORT_TEMPLATE_READ_ONLY',
    );
    expect(
      demo.put(`${REEL}/draft`, {
        editCounter: 0,
        name: 'Reel',
        description: null,
        definition: REEL_REPORT_DESIGN,
      }).error?.code,
    ).toBe('REPORT_TEMPLATE_READ_ONLY');
    expect(demo.post(`${REEL}/publish`, { editCounter: 0 }).error?.code).toBe(
      'REPORT_TEMPLATE_READ_ONLY',
    );
  });

  it('leaves the standard report as version 1 of the definition, never rewritten', () => {
    const state = admin().backend.store.read();
    const standard = state.reportTemplateVersions.find(
      ({ id }) => id === STANDARD_REPORT_TEMPLATE_VERSION_ID,
    );
    expect(standard?.definition.schemaVersion).toBe(1);
    expect(state.reportTemplateVersions).toHaveLength(2);
  });
});

describe('a template begun from a starting design', () => {
  it.each([
    ['REEL', REEL_REPORT_DESIGN],
    ['STANDARD', STANDARD_REPORT_DESIGN],
    ['BLANK', BLANK_REPORT_DESIGN],
  ] as const)(
    'begins as the %s design, with no copyright line',
    (name, design) => {
      const template = started(admin(), name);
      expect(template).toMatchObject({
        scope: 'GENERAL',
        survey: null,
        state: 'NEVER_PUBLISHED',
        hasDraft: true,
      });
      expect(designOf(template)).toEqual({
        ...design,
        data: { ...design.data, copyrightLine: null },
      });
      expect(template.draft?.problems).toEqual([]);
      expect(template.draft?.copyrightLine).toBeNull();
    },
  );

  it('may be for one questionnaire', () => {
    const template = started(admin(), 'REEL', SURVEY);
    expect(template).toMatchObject({ scope: 'SURVEY', survey: { id: SURVEY } });
  });

  it('may be a copy of the reel’s version', () => {
    const { status, data } = admin().post<ReportTemplateDetail>(TEMPLATES, {
      name: 'My reel',
      description: null,
      surveyId: null,
      copyFromVersionId: REEL_REPORT_TEMPLATE_VERSION_ID,
    });
    expect(status).toBe(200);
    expect(designOf(data).pages.map(({ id }) => id)).toEqual(
      REEL_REPORT_DESIGN.pages.map(({ id }) => id),
    );
  });

  it('refuses a starting design that is not one, a start and a copy together, and a report for any questionnaire that is not a design', () => {
    const demo = admin();
    const body = {
      name: 'New',
      description: null,
      surveyId: null,
      copyFromVersionId: null,
    };
    expect(
      demo.post(TEMPLATES, { ...body, startFrom: 'FANCY' }).error,
    ).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { fields: [{ path: 'startFrom' }] },
    });
    expect(
      demo.post(TEMPLATES, {
        ...body,
        startFrom: 'REEL',
        copyFromVersionId: REEL_REPORT_TEMPLATE_VERSION_ID,
      }).error,
    ).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { fields: [{ path: 'startFrom' }] },
    });
    // With neither, the draft is a copy of the standard, which is version 1.
    expect(demo.post(TEMPLATES, body).error).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { fields: [{ path: 'surveyId' }] },
    });
  });
});

describe('the draft of a design', () => {
  it('is saved whole, checked by the design’s own schema', () => {
    const demo = admin();
    const template = started(demo, 'BLANK');
    const design = designOf(template);
    const renamed: ReportDesign = {
      ...design,
      pages: design.pages.map((page, at) =>
        at === 0 ? { ...page, name: 'Opening' } : page,
      ),
    };
    const { status, data } = save(demo, template, renamed);
    expect(status).toBe(200);
    expect(designOf(data).pages[0].name).toBe('Opening');
    expect(data.draft?.editCounter).toBe(1);
  });

  it('is refused where the design is wrong, each fault under the definition', () => {
    const demo = admin();
    const template = started(demo, 'BLANK');
    const design = designOf(template);
    expect(save(demo, template, { ...design, pages: [] }).error).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { fields: [{ path: 'definition.pages' }] },
    });
    expect(
      save(demo, template, { ...design, minimumResponses: 1 }).error,
    ).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { fields: [{ path: 'definition.minimumResponses' }] },
    });
    expect(
      save(demo, template, {
        ...design,
        data: { ...design.data, minimums: { figures: 2, comments: null } },
      }).error,
    ).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { fields: [{ path: 'definition.data.minimums.figures' }] },
    });
  });

  it('may not go back to version 1 where the report is for any questionnaire', () => {
    const demo = admin();
    const template = started(demo, 'BLANK');
    const standard = demo.backend.store
      .read()
      .reportTemplateVersions.find(
        ({ id }) => id === STANDARD_REPORT_TEMPLATE_VERSION_ID,
      )?.definition;
    expect(save(demo, template, standard).error).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { fields: [{ path: 'definition.schemaVersion' }] },
    });
  });

  it('says what stands between it and publication, and is refused publication until it is put right', () => {
    const demo = admin();
    const template = started(demo, 'BLANK');
    const design = designOf(template);
    // Without the page that holds the account of anonymity.
    const saved = save(demo, template, {
      ...design,
      pages: design.pages.slice(0, 1),
    }).data;
    expect(saved.draft?.problems).toEqual([
      expect.objectContaining({ path: 'pages' }),
    ]);
    expect(publish(demo, saved).error).toMatchObject({
      code: 'REPORT_TEMPLATE_INCOMPLETE',
      details: { problems: [{ path: 'pages' }] },
    });
  });

  it('is published as a frozen version with its checksum, and can then be chosen for a cycle', () => {
    const demo = admin();
    const template = started(demo, 'REEL');
    const { status, data } = publish(demo, template);
    expect(status).toBe(200);
    expect(data).toMatchObject({ versionNumber: 1, onOffer: true });
    expect(data.definition.schemaVersion).toBe(2);
    expect(data.contentChecksum).toMatch(/^[0-9a-f]{64}$/);
    const bound = demo.put<CycleReportTemplateBinding>(
      `/cycles/${CYCLES.closed.id}/report-template`,
      {
        templateVersionId: data.id,
        expectedCurrentVersionId: REEL_REPORT_TEMPLATE_VERSION_ID,
        confirmedChangedQuestions: [],
      },
    );
    expect(bound.status).toBe(200);
    expect(bound.data).toMatchObject({
      templateName: 'A designed report',
      versionNumber: 1,
    });
  });
});

describe('a report of a cycle bound to a design', () => {
  const REPORT = `/reports/cycles/${CYCLES.closed.id}/ratees/${PEOPLE.tomasz.id}`;
  const bindStandard = (demo: Harness) =>
    demo.put<CycleReportTemplateBinding>(
      `/cycles/${CYCLES.closed.id}/report-template`,
      {
        templateVersionId: STANDARD_REPORT_TEMPLATE_VERSION_ID,
        expectedCurrentVersionId: REEL_REPORT_TEMPLATE_VERSION_ID,
        confirmedChangedQuestions: [],
      },
    );

  it('holds the pages of the standard report as a design once the standard report is bound', () => {
    const demo = admin();
    expect(bindStandard(demo).status).toBe(200);
    const { data } = demo.get<RateeReportDetail>(REPORT);
    expect(data.template.isStandard).toBe(true);
    expect(data.design.pages.map(({ name }) => name)).toEqual([
      'Summary',
      'Figures',
      'Questions',
      'Comments',
      'Anonymity',
    ]);
  });

  it('holds the reel’s pages while the reel is bound, and the classic layout beside them', () => {
    const demo = admin();
    const { data } = demo.get<RateeReportDetail>(REPORT);
    expect(bindStandard(demo).data).toMatchObject({
      templateName: 'Standard report',
      isStandard: true,
    });
    const before = demo.get<RateeReportDetail>(REPORT).data;
    expect(data.template).toMatchObject({ name: 'Reel', versionNumber: 1 });
    const keys = data.design.pages.map(({ key }) => key);
    expect(keys.slice(0, 3)).toEqual(['cover', 'how-to-read', 'overall']);
    expect(keys[keys.length - 1]).toBe('closing');
    expect(
      keys.filter((key) => key.startsWith('section-')).length,
    ).toBeGreaterThan(0);
    // The classic views still have their layout, built from the same figures.
    expect(data.layout.blocks.map(({ kind }) => kind)).toEqual(
      before.layout.blocks.map(({ kind }) => kind),
    );
    expect(data.combined).toEqual(before.combined);
    expect(data.questions).toEqual(before.questions);
  });

  it('is previewed on example data from a design not saved, and writes nothing', () => {
    const demo = admin();
    const before = demo.backend.store.read();
    const { status, data } = demo.post<ReportPreview>(`${TEMPLATES}/preview`, {
      definition: REEL_REPORT_DESIGN,
      templateId: null,
      templateVersionId: null,
      source: { kind: 'EXAMPLE', example: 'TWO_SCALES' },
    });
    expect(status).toBe(200);
    expect(data.report.design.pages.map(({ key }) => key)).toEqual([
      'cover',
      'how-to-read',
      'overall',
      'section-1',
      'section-2',
      'section-3',
      'standouts',
      'comments-none',
      'closing',
    ]);
    expect(demo.backend.store.read()).toEqual(before);
  });

  it('is refused a preview where the design cannot be published as it is', () => {
    const { error } = admin().post(`${TEMPLATES}/preview`, {
      definition: {
        ...BLANK_REPORT_DESIGN,
        pages: BLANK_REPORT_DESIGN.pages.slice(0, 1),
      },
      templateId: null,
      templateVersionId: null,
      source: { kind: 'EXAMPLE', example: 'CYCLE_A' },
    });
    expect(error).toMatchObject({
      code: 'REPORT_TEMPLATE_DOES_NOT_FIT',
      details: { problems: [{ path: 'pages' }] },
    });
  });
});
