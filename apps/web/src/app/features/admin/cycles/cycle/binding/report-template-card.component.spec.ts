import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type {
  CycleDetail,
  CycleReportTemplateBinding,
  IsoDateTime,
  QuestionId,
  ReportTemplateId,
  ReportTemplateVersionId,
  SurveyVersionId,
} from '@orbit360/contract';
import {
  STANDARD_REPORT_TEMPLATE_ID,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
} from '@orbit360/contract';
import { type Observable, of, throwError } from 'rxjs';
import { ReportTemplatesApi } from '../../../report-templates/data/report-templates.api';
import {
  STANDARD_SUMMARY,
  SURVEY_ID,
  aDetail,
  aSummary,
} from '../../../report-templates/testing/templates.testing';
import {
  clearBackendMode,
  setBackendMode,
} from '../../../../../core/backend/backend-mode';
import { aClosedCycle, aCycle } from '../../cycle.fixtures';
import {
  aRefusal,
  allSaid,
  control,
  dialogsOpenAndClose,
  openDialog,
  said,
} from '../../cycle.testing';
import { CycleBindingApi } from './cycle-binding.api';
import { ReportTemplateCardComponent } from './report-template-card.component';

const SECOND = 't-2' as ReportTemplateId;
const V3 = 'v-3' as ReportTemplateVersionId;
const STANDARD: CycleReportTemplateBinding = {
  cycleId: aCycle().id,
  templateId: STANDARD_REPORT_TEMPLATE_ID,
  templateName: 'Standard report',
  templateVersionId: STANDARD_REPORT_TEMPLATE_VERSION_ID,
  versionNumber: 1,
  isStandard: true,
  frozenAt: null,
};
const BOUND_TO_V3: CycleReportTemplateBinding = {
  ...STANDARD,
  templateId: SECOND,
  templateName: 'Team 360 report',
  templateVersionId: V3,
  versionNumber: 3,
  isStandard: false,
};
/** A binding of a released cycle: `frozenAt` is kept as information, and nothing is made of it. */
const FROZEN = {
  ...BOUND_TO_V3,
  frozenAt: '2026-12-23T02:00:00.000Z' as IsoDateTime,
};
const CAN_CHANGE =
  'Reports of this cycle are built with this template. You can change it at any time.';
const KEPT_UNTIL =
  'The results keep the template they were built with until an administrator computes again on the cycle’s results page.';
const SECOND_SUMMARY = aSummary({
  id: SECOND,
  state: 'PUBLISHED',
  latestVersionNumber: 3,
  hasDraft: false,
});
const SECOND_DETAIL = aDetail(undefined, {
  ...SECOND_SUMMARY,
  draft: null,
  versions: [3, 2].map((n) => ({
    id: `v-${n}` as ReportTemplateVersionId,
    versionNumber: n,
    publishedAt: '2026-12-01T03:00:00.000Z' as IsoDateTime,
    publishedBy: null,
    onOffer: true,
    contentChecksum: 'a'.repeat(64),
  })),
});

const STANDARD_DETAIL = aDetail(undefined, {
  ...STANDARD_SUMMARY,
  draft: null,
  versions: [
    {
      id: STANDARD_REPORT_TEMPLATE_VERSION_ID,
      versionNumber: 1,
      publishedAt: '2026-12-01T00:00:00.000Z' as IsoDateTime,
      publishedBy: null,
      onOffer: true,
      contentChecksum: 'b'.repeat(64),
    },
  ],
});

async function show(
  cycle: CycleDetail,
  bindings: readonly (CycleReportTemplateBinding | Error)[],
  change: () => Observable<CycleReportTemplateBinding> = () => of(BOUND_TO_V3),
) {
  let reads = 0;
  const binding = {
    read: vi.fn(() => {
      const next = bindings[Math.min(reads++, bindings.length - 1)];
      return next instanceof Error ? throwError(() => next) : of(next);
    }),
    change: vi.fn(change),
  };
  const templates = {
    list: vi.fn(() =>
      of({
        items: [SECOND_SUMMARY, STANDARD_SUMMARY],
        total: 2,
        page: 1,
        pageSize: 100,
      }),
    ),
    surveyVersion: vi.fn(() =>
      of({ id: cycle.surveyVersion.id, surveyId: SURVEY_ID }),
    ),
    get: vi.fn((id: string) =>
      of(id === SECOND ? SECOND_DETAIL : STANDARD_DETAIL),
    ),
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: CycleBindingApi, useValue: binding },
      { provide: ReportTemplatesApi, useValue: templates },
    ],
  });
  const fixture = TestBed.createComponent(ReportTemplateCardComponent);
  fixture.componentRef.setInput('cycle', cycle);
  const page = fixture.nativeElement as HTMLElement;
  document.body.appendChild(page);
  const settle = async () => {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();
  const press = async (root: ParentNode, name: string) => {
    control(root, name).click();
    await settle();
  };
  const choose = async (name: string, value: string) => {
    const select = page.querySelector<HTMLSelectElement>(
      `select[name="${name}"]`,
    )!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await settle();
  };
  return { fixture, page, binding, templates, settle, press, choose };
}

describe('ReportTemplateCardComponent', () => {
  beforeEach(dialogsOpenAndClose);

  it('shows the template and version bound, and that it may change at any time (the freeze is lifted by an earlier decision)', async () => {
    const { page } = await show(aCycle(), [BOUND_TO_V3]);

    expect(said(page.querySelector('h2'))).toBe('Report template');
    expect(allSaid(page, '.template-facts dd')).toEqual([
      'Team 360 report',
      'Version 3',
    ]);
    expect(said(page.querySelector('.binding-state'))).toBe(CAN_CHANGE);
    expect(control(page, 'Change template')).toBeTruthy();
  });

  describe('in a workspace of the platform, where the template is fixed once the cycle starts', () => {
    beforeEach(() => setBackendMode('platform'));
    afterEach(() => clearBackendMode());

    it('offers the change on a draft cycle and says when it stops', async () => {
      const { page, press } = await show(aCycle(), [BOUND_TO_V3]);

      expect(said(page.querySelector('.binding-state'))).toBe(
        'Reports of this cycle are built with this template. You can change it until the cycle starts.',
      );
      await press(page, 'Change template');
      expect(said(openDialog(page))).toContain('until the cycle starts');
      expect(said(openDialog(page))).not.toContain('at any time');
    });

    it('offers no change once the cycle has started, and says the template is fixed', async () => {
      const { page } = await show(aClosedCycle(), [FROZEN]);

      expect(said(page.querySelector('.binding-state'))).toBe(
        'Reports of this cycle are built with this template. It was fixed when the cycle started.',
      );
      expect(
        allSaid(page, 'button'),
      ).not.toContain('Change template');
      expect(said(page)).not.toMatch(/at any time|try again/i);
    });
  });

  it('never tells an administrator to try again when the server says the template is fixed', async () => {
    const { page, press, choose } = await show(aCycle(), [STANDARD], () =>
      throwError(() => aRefusal('CYCLE_REPORT_TEMPLATE_FROZEN', undefined, 409)),
    );
    await press(page, 'Change template');
    await choose('template', SECOND);
    await press(openDialog(page) ?? page, 'Change template');
    expect(said(page)).toContain('fixed once a cycle starts');
    expect(said(page)).not.toMatch(/try again|ask for help/i);
  });

  it('says the standard report is the one every cycle starts with', async () => {
    const { page } = await show(aCycle(), [STANDARD]);

    expect(allSaid(page, '.template-facts dd')).toEqual([
      'Standard report, the report every cycle starts with',
      'Version 1',
    ]);
  });

  it('once results are released, still offers the control and never says the binding is fixed (the freeze is lifted by an earlier decision)', async () => {
    const { page } = await show(aClosedCycle({ resultsReleased: true }), [
      FROZEN,
    ]);

    expect(allSaid(page, '.template-facts dd')).toEqual([
      'Team 360 report',
      'Version 3',
    ]);
    expect(control(page, 'Change template')).toBeTruthy();
    expect(said(page.querySelector('.binding-state'))).toBe(CAN_CHANGE);
    expect(said(page)).not.toMatch(/fixed|frozen/i);
    expect(said(page)).not.toContain('23 Dec 2026');
  });

  it('reads the binding again when the cycle changes, and a release made on the page leaves the control offered (the freeze is lifted by an earlier decision)', async () => {
    const { fixture, page, binding, settle } = await show(aClosedCycle(), [
      BOUND_TO_V3,
      FROZEN,
    ]);

    fixture.componentRef.setInput(
      'cycle',
      aClosedCycle({ resultsReleased: true }),
    );
    await settle();

    expect(binding.read).toHaveBeenCalledTimes(2);
    expect(control(page, 'Change template')).toBeTruthy();
    expect(said(page.querySelector('.binding-state'))).toBe(CAN_CHANGE);
  });

  it('says when the binding could not be read, and reads it again when asked', async () => {
    const { page, press } = await show(aCycle(), [
      aRefusal('INTERNAL_ERROR', undefined, 500),
      STANDARD,
    ]);

    expect(said(page.querySelector('.alert-title'))).toBe(
      'The report template of this cycle could not be loaded.',
    );
    await press(page, 'Try again');
    expect(allSaid(page, '.template-facts dd')[0]).toBe(
      'Standard report, the report every cycle starts with',
    );
  });

  it('8.1 offers the standard and the published templates for the cycle’s survey, and changes the binding behind the dialog', async () => {
    const { page, binding, press, choose } = await show(aCycle(), [STANDARD]);

    await press(page, 'Change template');
    const dialog = openDialog(page)!;
    expect(said(dialog.querySelector('h2'))).toBe(
      'Change the report template?',
    );
    expect(allSaid(dialog, 'select[name="template"] option')).toEqual([
      'Standard report (in use now)',
      'Team 360 report',
    ]);

    await choose('template', SECOND);
    expect(allSaid(dialog, 'select[name="version"] option')).toEqual([
      'Version 3, published 1 Dec 2026',
      'Version 2, published 1 Dec 2026',
    ]);
    await press(dialog, 'Change template');

    expect(binding.change).toHaveBeenCalledWith(aCycle().id, {
      templateVersionId: V3,
      expectedCurrentVersionId: STANDARD_REPORT_TEMPLATE_VERSION_ID,
      confirmedChangedQuestions: [],
    });
    expect(openDialog(page)).toBeNull();
    expect(allSaid(page, '.template-facts dd')).toEqual([
      'Team 360 report',
      'Version 3',
    ]);
    expect(said(page.querySelector('[role="status"] .alert-title'))).toBe(
      'Reports of this cycle are now built with Team 360 report, version 3.',
    );
    expect(page.querySelector('.kept')).toBeNull();
  });

  it('after a change on a cycle whose results exist, says in one sentence that they keep the template until computed again, and links to the results page', async () => {
    const cycle = aClosedCycle();
    const { page, press, choose } = await show(cycle, [STANDARD]);

    await press(page, 'Change template');
    await choose('template', SECOND);
    await press(openDialog(page)!, 'Change template');

    const status = page.querySelector('[role="status"]')!;
    expect(allSaid(status, 'p')).toEqual([
      'Reports of this cycle are now built with Team 360 report, version 3.',
      'No results were worked out again.',
      KEPT_UNTIL,
    ]);
    expect(status.querySelector('.kept a')?.getAttribute('href')).toBe(
      `/admin/reports/${cycle.id}`,
    );

    await press(page, 'Change template');
    expect(page.querySelector('.kept')).toBeNull();
  });

  it('sends nothing when the version chosen is the one in use', async () => {
    const { page, binding, press } = await show(aCycle(), [STANDARD]);

    await press(page, 'Change template');
    await press(openDialog(page)!, 'Change template');

    expect(binding.change).not.toHaveBeenCalled();
    expect(said(openDialog(page)?.querySelector('.alert-title'))).toBe(
      'This is the version this cycle uses now.',
    );
  });

  it('lists the changed questions and sends them only once confirmed', async () => {
    const changed = [
      { questionId: 'q-7' as QuestionId, title: 'Develops others' },
    ];
    const answers: Observable<CycleReportTemplateBinding>[] = [
      throwError(() =>
        aRefusal('REPORT_TEMPLATE_CONFIRMATION_NEEDED', {
          checkedAgainstSurveyVersionId: 'sv-1' as SurveyVersionId,
          cycleSurveyVersionId: 'sv-2' as SurveyVersionId,
          changedQuestions: changed,
        }),
      ),
      of(BOUND_TO_V3),
    ];
    const { page, binding, press, choose } = await show(
      aCycle(),
      [STANDARD],
      () => answers.shift()!,
    );

    await press(page, 'Change template');
    await choose('template', SECOND);
    await press(openDialog(page)!, 'Change template');

    const dialog = openDialog(page)!;
    expect(said(dialog.querySelector('.confirm p'))).toBe(
      'This version was checked against another version of the survey than this cycle’s, version 2. These questions it names have changed wording, type or scale since:',
    );
    expect(allSaid(dialog, '.confirm li')).toEqual(['Develops others']);

    await press(dialog, 'Change template');
    expect(binding.change).toHaveBeenCalledTimes(1);
    expect(said(dialog.querySelector('.confirm .error'))).toBe(
      'Tick the box to confirm you have checked these questions.',
    );

    dialog
      .querySelector<HTMLInputElement>('.confirm input[type="checkbox"]')!
      .click();
    await press(dialog, 'Change template');

    expect(binding.change).toHaveBeenLastCalledWith(aCycle().id, {
      templateVersionId: V3,
      expectedCurrentVersionId: STANDARD_REPORT_TEMPLATE_VERSION_ID,
      confirmedChangedQuestions: ['q-7'],
    });
    expect(openDialog(page)).toBeNull();
  });

  it('lists every reason a version does not fit, and leaves the binding as it was', async () => {
    const { page, press, choose } = await show(aCycle(), [STANDARD], () =>
      throwError(() =>
        aRefusal(
          'REPORT_TEMPLATE_DOES_NOT_FIT',
          {
            problems: [
              {
                path: 'blocks.2',
                message: 'Question Q9 is not in this survey version.',
              },
              {
                path: 'scoring',
                message: 'Peer raters are not in this cycle.',
              },
            ],
          },
          422,
        ),
      ),
    );

    await press(page, 'Change template');
    await choose('template', SECOND);
    await press(openDialog(page)!, 'Change template');

    const dialog = openDialog(page)!;
    expect(said(dialog.querySelector('.alert-title'))).toBe(
      'This version does not fit this cycle.',
    );
    expect(allSaid(dialog, '.problems li')).toEqual([
      'Question Q9 is not in this survey version.',
      'Peer raters are not in this cycle.',
    ]);
    expect(allSaid(page, '.template-facts dd')[0]).toBe(
      'Standard report, the report every cycle starts with',
    );
  });

  it('8.3 a release made meanwhile no longer stops the change (the freeze is lifted by an earlier decision): it goes through, and the control stays offered', async () => {
    const released = aClosedCycle({ resultsReleased: true });
    const { page, binding, press, choose } = await show(
      released,
      [{ ...STANDARD, frozenAt: FROZEN.frozenAt }],
      () => of(FROZEN),
    );

    await press(page, 'Change template');
    await choose('template', SECOND);
    await press(openDialog(page)!, 'Change template');

    expect(binding.change).toHaveBeenCalledWith(released.id, {
      templateVersionId: V3,
      expectedCurrentVersionId: STANDARD_REPORT_TEMPLATE_VERSION_ID,
      confirmedChangedQuestions: [],
    });
    expect(openDialog(page)).toBeNull();
    expect(page.querySelector('[role="alert"]')).toBeNull();
    expect(allSaid(page, '.template-facts dd')).toEqual([
      'Team 360 report',
      'Version 3',
    ]);
    expect(said(page.querySelector('.kept'))).toBe(KEPT_UNTIL);
    expect(control(page, 'Change template')).toBeTruthy();
  });

  it('a change made by someone else meanwhile closes the dialog and shows theirs', async () => {
    const { page, press, choose } = await show(
      aCycle(),
      [STANDARD, BOUND_TO_V3],
      () => throwError(() => aRefusal('CYCLE_REPORT_TEMPLATE_STALE')),
    );

    await press(page, 'Change template');
    await choose('template', SECOND);
    await press(openDialog(page)!, 'Change template');

    expect(openDialog(page)).toBeNull();
    expect(said(page.querySelector('[role="alert"] .alert-title'))).toBe(
      'Someone else changed this cycle’s template since you opened the page.',
    );
    expect(allSaid(page, '.template-facts dd')).toEqual([
      'Team 360 report',
      'Version 3',
    ]);
  });

  it('uses no word that ranks people', async () => {
    const { page, press } = await show(aCycle(), [STANDARD]);
    await press(page, 'Change template');

    expect(said(page)).not.toMatch(/\b(score|grade|rank)/i);
  });
});
