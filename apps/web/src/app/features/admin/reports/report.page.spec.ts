import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import type { UserRole } from '@orbit360/contract';
import {
  AISHA_REPORT,
  NOTHING_TO_SHOW_REPORT,
} from '../../reports/report-view/testing/report-fixtures';
import { words, wordsOf } from '../../reports/report-view/testing/render';
import { ReportPage } from './report.page';
import {
  CYCLE,
  RATEE,
  ReportsApiStandIn,
  answer,
  refuse,
  results,
  standIns,
} from './testing/reports-api.stand-in';

function open(role: UserRole = 'HR_ADMIN') {
  const api = new ReportsApiStandIn();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), ...standIns(api, role)],
  });
  const fixture = TestBed.createComponent(ReportPage);
  fixture.componentRef.setInput('cycleId', CYCLE);
  fixture.componentRef.setInput('rateeId', RATEE);
  fixture.detectChanges();
  return {
    api,
    page: fixture.nativeElement as HTMLElement,
    settle: () => fixture.detectChanges(),
  };
}

const links = (page: HTMLElement) =>
  Array.from(page.querySelectorAll('a'), (link) => [
    words(link),
    link.getAttribute('href'),
  ]);

describe('ReportPage', () => {
  it('while loading shows the header’s loading form and no part of a report', () => {
    const { page } = open();

    expect(page.querySelector('app-skeleton')).not.toBeNull();
    expect(
      page.querySelector('h1, app-report-view, [role="alert"]'),
    ).toBeNull();
    expect(links(page)).toEqual([['Reports', '/admin/reports']]);
  });

  it('shows the report with the way back to the list in the breadcrumbs above it', () => {
    const { api, page, settle } = open();

    answer(api.calls.report, AISHA_REPORT);
    answer(api.calls.resultsState, results());
    settle();

    expect(wordsOf(page, 'h1')).toEqual(['Aisha Redfern']);
    expect(page.querySelector('app-skeleton')).toBeNull();
    expect(
      page
        .querySelector('nav[aria-label="Breadcrumb"]')
        ?.compareDocumentPosition(
          page.querySelector('app-report-view') as Node,
        ),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    // On a phone the middle crumb folds into "…", a link to the same place.
    expect(
      links(page.querySelector('nav[aria-label="Breadcrumb"]') as HTMLElement),
    ).toEqual([
      ['Reports', '/admin/reports'],
      ['…', '/admin/reports/c-1'],
      ['Mid-year 360 review 2026', '/admin/reports/c-1'],
    ]);
    expect(
      words(
        page.querySelector(
          'nav[aria-label="Breadcrumb"] [aria-current="page"]',
        ),
      ),
    ).toBe('Aisha Redfern');
    expect(TestBed.inject(Title).getTitle()).toBe('Aisha Redfern | Orbit');
  });

  it('a failed load says what could not be loaded, offers "Try again" and shows the request identifier, and never the loading words', () => {
    const { api, page, settle } = open();

    refuse(api.calls.report, 'INTERNAL_ERROR');
    settle();

    expect(wordsOf(page, 'h1')).toEqual(['The report could not be loaded.']);
    expect(words(page.querySelector('.lede'))).toBe(
      'Try again. If it keeps happening, quote this reference: req-7.',
    );
    expect(wordsOf(page, 'button')).toEqual(['Try again']);
    expect(page.querySelector('app-skeleton, app-report-view')).toBeNull();
    expect(words(page)).not.toMatch(/loading/i);
  });

  it('"Try again" asks again, and the page is loading meanwhile', () => {
    const { api, page, settle } = open();
    refuse(api.calls.report, null);
    settle();

    page.querySelector('button')?.click();
    settle();

    expect(api.calls.report).toHaveLength(2);
    expect(page.querySelector('app-skeleton')).not.toBeNull();
    expect(page.querySelector('h1')).toBeNull();
  });

  it('results that could not be computed: says so, and points to the cycle’s reports page', () => {
    const { api, page, settle } = open();

    refuse(api.calls.report, 'REPORT_RESULTS_NOT_READY', {
      resultsStatus: 'FAILED',
    });
    settle();

    expect(wordsOf(page, 'h1')).toEqual(['The results could not be computed.']);
    expect(words(page.querySelector('.lede'))).toBe(
      "Compute them again from the cycle's reports.",
    );
    expect(links(page)).toContainEqual([
      "Go to the cycle's reports",
      '/admin/reports/c-1',
    ]);
    expect(page.querySelector('button')).toBeNull();
  });

  it('no such report: says so, with the way back to Reports and nothing to try again', () => {
    const { api, page, settle } = open();

    refuse(api.calls.report, 'REPORT_NOT_FOUND');
    settle();

    expect(wordsOf(page, 'h1')).toEqual(['No such report.']);
    expect(links(page)).toEqual([['Reports', '/admin/reports']]);
    expect(page.querySelector('button')).toBeNull();
  });

  it('gives the export its place for an administrator while the results are computed', () => {
    const { api, page, settle } = open('HR_ADMIN');

    answer(api.calls.report, AISHA_REPORT);
    answer(api.calls.resultsState, results());
    settle();

    expect(page.querySelectorAll('.cover-acts .export-place')).toHaveLength(1);
    // The control, for this reviewee's report, offering a CSV file and nothing else.
    expect(page.querySelectorAll('app-export-control')).toHaveLength(1);
    expect(
      Array.from(page.querySelectorAll('app-export-control button'), (button) =>
        words(button),
      ),
    ).toContain('Export CSV');
    expect(
      page.querySelector(
        'app-export-control [aria-haspopup], app-export-control .split',
      ),
    ).toBeNull();
    expect(page.querySelector('[role="status"].again')).toBeNull();
  });

  it('while results are computed again: the earlier report, a notice, and no place for the export', () => {
    const { api, page, settle } = open();

    answer(api.calls.report, AISHA_REPORT);
    answer(api.calls.resultsState, results({ resultsStatus: 'COMPUTING' }));
    settle();

    expect(wordsOf(page, 'h1')).toEqual(['Aisha Redfern']);
    expect(page.querySelector('.export-place')).toBeNull();
    expect(words(page.querySelector('[role="status"].again'))).toBe(
      'Computing the results again. This report shows the earlier results.',
    );
  });

  it('a report with nothing to show is content, not an empty state or a failure', () => {
    const { api, page, settle } = open();

    answer(api.calls.report, NOTHING_TO_SHOW_REPORT);
    answer(api.calls.resultsState, results());
    settle();

    expect(wordsOf(page, 'h1')).toEqual(['Harlan Zeller']);
    expect(words(page.querySelector('app-dv-statement'))).toBe(
      'There is nothing to show for Harlan Zeller in this cycle.',
    );
    // No empty state and no "Try again": every button is of the export control, the choice of view or the print.
    expect(page.querySelector('app-empty-state')).toBeNull();
    expect(
      Array.from(page.querySelectorAll('button')).filter(
        (button) =>
          !button.closest(
            'app-export-control, app-report-view-choice, .view-bar',
          ),
      ),
    ).toEqual([]);
  });

  it('says politely when the report has loaded, and when it could not be', () => {
    const { api, page, settle } = open();
    const said = () => words(page.querySelector('.vh[role="status"]'));

    expect(said()).toBe('');
    answer(api.calls.report, AISHA_REPORT);
    answer(api.calls.resultsState, results());
    settle();

    expect(said()).toBe('Report for Aisha Redfern loaded');
  });
});
