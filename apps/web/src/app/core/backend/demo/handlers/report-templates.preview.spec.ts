import {
  REEL_REPORT_TEMPLATE_VERSION_ID,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  type CycleReportTemplateBinding,
  type Page,
  type RateeReportDetail,
  type ReportPreview,
  type ReportTemplateSummary,
} from '@orbit360/contract';
import { CYCLES, PEOPLE, harness } from '../testing/harness';
import {
  STANDARD,
  NOBODY,
  TEMPLATES,
  admin,
  created,
  draftOf,
  reworded,
  incomplete,
  published,
} from '../testing/report-templates';

describe('previewing a definition', () => {
  const PREVIEW = `${TEMPLATES}/preview`;
  const onCycle = (cycle = CYCLES.closed.id, ratee = PEOPLE.tomasz.id) => ({
    kind: 'CYCLE',
    cycleId: cycle,
    rateeId: ratee,
  });
  const body = (over: Record<string, unknown> = {}) => ({
    definition: STANDARD,
    templateId: null,
    templateVersionId: null,
    source: { kind: 'EXAMPLE', example: 'CYCLE_A' },
    ...over,
  });

  it('builds a report on example data and writes nothing', () => {
    const demo = admin();
    const before = demo.backend.store.read();
    const { status, data } = demo.post<ReportPreview>(PREVIEW, body());
    expect(status).toBe(200);
    expect(data).toMatchObject({ source: 'EXAMPLE', isExampleData: true });
    expect(data.report.template.name).toBe('Unsaved template');
    expect(data.report.layout.blocks.length).toBeGreaterThan(0);
    expect(demo.backend.store.read()).toEqual(before);
  });

  it('builds the seeded results of a closed cycle with the draft as it is being written', () => {
    const demo = admin();
    const template = created(demo);
    const { status, data } = demo.post<ReportPreview>(
      PREVIEW,
      body({
        definition: reworded(draftOf(template)),
        templateId: template.id,
        source: onCycle(),
      }),
    );
    expect(status).toBe(200);
    expect(data).toMatchObject({ source: 'CYCLE', isExampleData: false });
    expect(data.report.ratee.displayName).toBe('Tomasz Vale');
    expect(data.report.cycle.name).toBe('Spring feedback round');
    expect(data.report.template).toMatchObject({
      templateId: template.id,
      name: 'Team report',
      versionNumber: 1,
      isStandard: false,
    });
    // The same figures as the report itself: a preview reads the stored results.
    const report = demo.get<RateeReportDetail>(
      `/reports/cycles/${CYCLES.closed.id}/ratees/${PEOPLE.tomasz.id}`,
    ).data;
    expect(data.report.questions).toEqual(report.questions);
    expect(data.report.groups).toEqual(report.groups);
  });

  it('records a preview on a cycle by its ratee and template, and nothing of the report', () => {
    const demo = admin();
    demo.post(PREVIEW, body({ source: onCycle() }));
    const entry = demo.backend.store.read().auditEntries.at(-1);
    expect(entry).toMatchObject({
      action: 'REPORT_PREVIEWED',
      entityType: 'CYCLE',
      entityId: CYCLES.closed.id,
      facts: { rateeId: PEOPLE.tomasz.id, templateVersion: 'DRAFT' },
    });
  });

  it('keeps a withheld group withheld, whatever the definition', () => {
    const { data } = admin().post<ReportPreview>(
      PREVIEW,
      body({ source: onCycle(CYCLES.closed.id, PEOPLE.mei.id) }),
    );
    const peers = data.report.groups.find(
      (group) => group.raterGroupType === 'PEER',
    );
    expect(peers?.outcome).toBe('WITHHELD');
  });

  it('previews a published version by its own definition, and refuses another under its name', () => {
    const demo = admin();
    const version = published(demo);
    const named = {
      templateId: version.templateId,
      templateVersionId: version.id,
      source: onCycle(),
    };
    const shown = demo.post<ReportPreview>(
      PREVIEW,
      body({ ...named, definition: version.definition }),
    );
    expect(shown.data.report.template).toMatchObject({
      templateVersionId: version.id,
      versionNumber: 1,
    });
    expect(
      demo.post(PREVIEW, body({ ...named, definition: STANDARD })).error,
    ).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { fields: [{ path: 'definition' }] },
    });
  });

  it('is held to what an administrator may read: a closed cycle with results, and one of its ratees', () => {
    const demo = admin();
    expect(
      demo.post(
        PREVIEW,
        body({ source: onCycle(CYCLES.active.id, PEOPLE.helena.id) }),
      ).error?.code,
    ).toBe('REPORT_CYCLE_NOT_CLOSED');
    expect(
      demo.post(
        PREVIEW,
        body({ source: onCycle(CYCLES.closed.id, PEOPLE.bao.id) }),
      ).error?.code,
    ).toBe('REPORT_NOT_FOUND');
    expect(
      harness()
        .as('tomasz')
        .post(PREVIEW, body({ source: onCycle() })).error?.code,
    ).toBe('FORBIDDEN');
  });

  it('shows nothing for a definition that does not fit, and lists why', () => {
    const answer = admin().post(
      PREVIEW,
      body({ definition: incomplete(STANDARD), source: onCycle() }),
    );
    expect(answer.status).toBe(422);
    expect(answer.error?.code).toBe('REPORT_TEMPLATE_DOES_NOT_FIT');
    expect(
      (answer.error?.details as { problems: unknown[] }).problems.length,
    ).toBeGreaterThan(0);
  });

  it('refuses a body that is not one of the two sources, a definition the schema refuses, and names it does not know', () => {
    const demo = admin();
    const code = (over: Record<string, unknown>) =>
      demo.post(PREVIEW, body(over)).error?.code;
    expect(code({ source: { kind: 'EXAMPLE', example: 'NO_SUCH' } })).toBe(
      'VALIDATION_FAILED',
    );
    expect(
      code({
        source: {
          kind: 'EXAMPLE',
          example: 'CYCLE_A',
          cycleId: CYCLES.closed.id,
        },
      }),
    ).toBe('VALIDATION_FAILED');
    expect(code({ source: { kind: 'CYCLE', cycleId: CYCLES.closed.id } })).toBe(
      'VALIDATION_FAILED',
    );
    expect(code({ source: { kind: 'OTHER' } })).toBe('VALIDATION_FAILED');
    expect(code({ definition: { schemaVersion: 1 } })).toBe(
      'VALIDATION_FAILED',
    );
    expect(code({ templateId: NOBODY })).toBe('REPORT_TEMPLATE_NOT_FOUND');
    expect(code({ templateVersionId: NOBODY })).toBe(
      'REPORT_TEMPLATE_NOT_FOUND',
    );
  });
});

describe('a published version bound to a cycle', () => {
  it('is the template the cycle’s reports are then built with', () => {
    const demo = admin();
    const version = published(demo);
    const address = `/cycles/${CYCLES.closed.id}/report-template`;
    const bound = demo.put<CycleReportTemplateBinding>(address, {
      templateVersionId: version.id,
      expectedCurrentVersionId: REEL_REPORT_TEMPLATE_VERSION_ID,
      confirmedChangedQuestions: [],
    });
    expect(bound.status).toBe(200);
    expect(bound.data).toMatchObject({
      templateName: 'Team report',
      versionNumber: 1,
      isStandard: false,
    });
    const report = demo.get<RateeReportDetail>(
      `/reports/cycles/${CYCLES.closed.id}/ratees/${PEOPLE.tomasz.id}`,
    ).data;
    expect(report.template).toMatchObject({
      templateVersionId: version.id,
      name: 'Team report',
    });
    const row = demo
      .get<Page<ReportTemplateSummary>>(TEMPLATES)
      .data.items.find(({ id }) => id === version.templateId);
    expect(row?.boundCycleCount).toBe(1);
  });
});
