import type {
  CycleId,
  CycleSummary,
  Page,
  RateeReportSummary,
  ReportPreview,
  ReportPreviewRequest,
  ReportTemplateDefinition,
  UserId,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure } from '../../../../core/api/api-failure';
import { AISHA_REPORT } from '../../../reports/report-view/testing/report-fixtures';
import { allSaid, render, said, settle } from '../../dashboard/render.testing';
import { STANDARD_DEFINITION, TEMPLATE_ID } from '../testing/templates.testing';
import { PreviewApi } from './preview.api';
import { TemplatePreviewComponent } from './template-preview.component';

function standIn() {
  const calls = {
    preview: [] as {
      request: ReportPreviewRequest;
      answer: Subject<ReportPreview>;
    }[],
    cycles: [] as Subject<Page<CycleSummary>>[],
    ratees: [] as {
      cycleId: CycleId;
      answer: Subject<Page<RateeReportSummary>>;
    }[],
  };
  const api: Partial<Record<keyof PreviewApi, unknown>> = {
    preview: (request: ReportPreviewRequest) => {
      const answer = new Subject<ReportPreview>();
      calls.preview.push({ request, answer });
      return answer;
    },
    closedCycles: () => {
      const answer = new Subject<Page<CycleSummary>>();
      calls.cycles.push(answer);
      return answer;
    },
    ratees: (cycleId: CycleId) => {
      const answer = new Subject<Page<RateeReportSummary>>();
      calls.ratees.push({ cycleId, answer });
      return answer;
    },
  };
  return { calls, provider: { provide: PreviewApi, useValue: api } };
}

const done = <T>(subject: Subject<T>, value: T) => {
  subject.next(value);
  subject.complete();
};

const page = <T>(items: readonly T[]): Page<T> =>
  ({
    items,
    page: 1,
    pageSize: 100,
    total: items.length,
  }) as unknown as Page<T>;

const CYCLE = {
  id: 'c-1' as CycleId,
  name: 'Team 2026',
  resultsComputedAt: '2026-11-30T00:00:00Z',
} as CycleSummary;
const NOT_COMPUTED = {
  id: 'c-2' as CycleId,
  name: 'Not computed',
  resultsComputedAt: null,
} as CycleSummary;
const AISHA_ROW = {
  ratee: { id: 'u-aisha' as UserId, displayName: 'Aisha Redfern' },
} as RateeReportSummary;

async function open(
  definition: ReportTemplateDefinition = STANDARD_DEFINITION,
) {
  const { calls, provider } = standIn();
  const fixture = render(
    TemplatePreviewComponent,
    { definition, templateId: TEMPLATE_ID, templateVersionId: null },
    [provider],
  );
  const root = fixture.nativeElement as HTMLElement;
  const button = (words: string) => {
    const found = Array.from(root.querySelectorAll('button')).find(
      (b) => said(b) === words,
    );
    if (!found) throw new Error(`no button "${words}"`);
    return found;
  };
  const choose = (name: string, value: string) => {
    const select = root.querySelector<HTMLSelectElement>(
      `select[name="${name}"]`,
    );
    if (!select) throw new Error(`no select ${name}`);
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  await settle(fixture);
  return { fixture, root, calls, button, choose };
}

describe('TemplatePreviewComponent', () => {
  // The test's document lays nothing out, so it has no way to scroll.
  const scroll = Element.prototype.scrollIntoView;
  beforeEach(() => {
    Element.prototype.scrollIntoView = () => undefined;
  });
  afterEach(() => {
    Element.prototype.scrollIntoView = scroll;
  });

  it('previews the draft as it stands with example data, writing nothing first', async () => {
    const { root, calls, button, choose, fixture } = await open();
    expect(calls.preview.length).toBe(0);
    choose('example', 'CYCLE_B');
    button('Show the preview').click();
    expect(calls.preview[0].request).toEqual({
      definition: STANDARD_DEFINITION,
      templateId: TEMPLATE_ID,
      templateVersionId: null,
      source: { kind: 'EXAMPLE', example: 'CYCLE_B' },
    });
    done<ReportPreview>(calls.preview[0].answer, {
      source: 'EXAMPLE',
      isExampleData: true,
      report: AISHA_REPORT,
    });
    await settle(fixture);
    const banner = said(root.querySelector('.preview-banner'));
    expect(banner).toContain('Preview: not what readers see');
    expect(banner).toContain('Example data');
    expect(banner).toContain('Ben in cycle B');
    expect(root.querySelector('app-report-view')).not.toBeNull();
  });

  it('previews a closed cycle with computed results for a chosen person, saying it is real', async () => {
    const { root, calls, button, choose, fixture } = await open();
    button('A closed cycle').click();
    await settle(fixture);
    done(calls.cycles[0], page([CYCLE, NOT_COMPUTED]));
    await settle(fixture);
    expect(allSaid(root, 'select[name="cycle"] option')).toEqual([
      'Choose a cycle',
      'Team 2026',
    ]);
    choose('cycle', CYCLE.id);
    await settle(fixture);
    expect(calls.ratees[0].cycleId).toBe(CYCLE.id);
    done(calls.ratees[0].answer, page([AISHA_ROW]));
    await settle(fixture);
    choose('ratee', 'u-aisha');
    await settle(fixture);
    button('Show the preview').click();
    expect(calls.preview[0].request.source).toEqual({
      kind: 'CYCLE',
      cycleId: CYCLE.id,
      rateeId: 'u-aisha',
    });
    done<ReportPreview>(calls.preview[0].answer, {
      source: 'CYCLE',
      isExampleData: false,
      report: AISHA_REPORT,
    });
    await settle(fixture);
    const banner = said(root.querySelector('.preview-banner'));
    expect(banner).toContain('Preview: not what readers see');
    expect(banner).not.toContain('Example data');
  });

  it('lists the problems where the template does not fit, and shows no report', async () => {
    const { root, calls, button, fixture } = await open();
    button('Show the preview').click();
    calls.preview[0].answer.error(
      new ApiFailure(
        422,
        'REPORT_TEMPLATE_DOES_NOT_FIT',
        'x',
        {
          problems: [
            {
              path: 'blocks.3',
              message: 'Question q-9 is not in this survey.',
            },
          ],
        },
        null,
      ),
    );
    await settle(fixture);
    expect(said(root.querySelector('.does-not-fit'))).toContain(
      'Question q-9 is not in this survey.',
    );
    expect(root.querySelector('app-report-view')).toBeNull();
  });

  it('says why a cycle cannot be previewed, in its own words', async () => {
    const { root, calls, button, fixture } = await open();
    button('Show the preview').click();
    calls.preview[0].answer.error(
      new ApiFailure(409, 'REPORT_CYCLE_NOT_CLOSED', 'x', undefined, null),
    );
    await settle(fixture);
    expect(said(root.querySelector('[role="alert"]'))).toContain(
      'This cycle is not closed yet',
    );
    expect(root.querySelector('app-report-view')).toBeNull();
  });

  it('offers How this is worked out beside each average with its arithmetic', async () => {
    const { root, calls, button, fixture } = await open();
    button('Show the preview').click();
    done<ReportPreview>(calls.preview[0].answer, {
      source: 'EXAMPLE',
      isExampleData: true,
      report: AISHA_REPORT,
    });
    await settle(fixture);
    const explained = root.querySelectorAll('app-how-worked-out');
    expect(explained.length).toBeGreaterThan(0);
    expect(said(explained[0].querySelector('summary'))).toContain(
      'How this is worked out',
    );
    expect(said(explained[0].querySelector('.arithmetic'))).toMatch(/÷ \d+ = /);
  });

  it('says the preview is out of date once the template changes', async () => {
    const { root, calls, button, fixture } = await open();
    button('Show the preview').click();
    done<ReportPreview>(calls.preview[0].answer, {
      source: 'EXAMPLE',
      isExampleData: true,
      report: AISHA_REPORT,
    });
    await settle(fixture);
    expect(root.querySelector('.out-of-date')).toBeNull();
    fixture.componentRef.setInput('definition', {
      ...STANDARD_DEFINITION,
      parts: [] as const,
    });
    await settle(fixture);
    expect(said(root.querySelector('.out-of-date'))).toContain('Show it again');
  });

  it('never calls a figure a score, a grade or a rank', async () => {
    const { root, calls, button, fixture } = await open();
    button('Show the preview').click();
    done<ReportPreview>(calls.preview[0].answer, {
      source: 'EXAMPLE',
      isExampleData: true,
      report: AISHA_REPORT,
    });
    await settle(fixture);
    const pane = root.querySelector('.preview-pane');
    expect(said(pane)).not.toMatch(/\b(score|grade|rank)/i);
  });
});
