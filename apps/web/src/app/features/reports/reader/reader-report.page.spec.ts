import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { REPORTS_TO_READ } from '../../../core/layout/report-availability';
import { AISHA_REPORT } from '../report-view/testing/report-fixtures';
import { words } from '../report-view/testing/render';
import { ReaderReportPage } from './reader-report.page';
import type { ReaderView } from './reader.words';
import {
  CYCLE,
  ME,
  ReaderApiStandIn,
  answer,
  refuse,
  standIns,
} from './testing/reader-api.stand-in';

function open(view: ReaderView = 'mine') {
  const api = new ReaderApiStandIn();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), ...standIns(api)],
  });
  const fixture = TestBed.createComponent(ReaderReportPage);
  fixture.componentRef.setInput('cycleId', CYCLE);
  fixture.componentRef.setInput('rateeId', ME);
  fixture.componentRef.setInput('view', view);
  fixture.detectChanges();
  const page = fixture.nativeElement as HTMLElement;
  return { api, page, settle: () => fixture.detectChanges() };
}

const crumbs = (page: HTMLElement) =>
  Array.from(page.querySelectorAll('app-breadcrumbs a'), (a) => [
    words(a),
    a.getAttribute('href'),
  ]);

describe('ReaderReportPage', () => {
  it('asks for the report the address names, and only that', () => {
    const { api } = open();

    expect(api.calls.report).toHaveLength(1);
    expect(api.asked).toEqual([[CYCLE, ME]]);
  });

  it('while loading shows the loading form and the way back, and no report', () => {
    const { page } = open();

    expect(page.querySelector('app-page-header')).not.toBeNull();
    expect(page.querySelector('app-report-view, [role="alert"]')).toBeNull();
    expect(crumbs(page)).toEqual([['My reports', '/reports']]);
  });

  it('shows the report view with no export and no administration control', () => {
    const { api, page, settle } = open();

    answer(api.calls.report, AISHA_REPORT);
    settle();

    expect(page.querySelector('app-report-view')).not.toBeNull();
    expect(page.querySelector('app-export-control, .export-place')).toBeNull();
    expect(words(page)).not.toMatch(/Compute again|Release|Export/);
    expect(
      Array.from(page.querySelectorAll('a'), (a) => a.getAttribute('href')),
    ).not.toContain('/admin/reports');
    expect(crumbs(page)).toEqual([['My reports', '/reports']]);
  });

  it('offers the guide to the reviewee, and not to a manager reading from the team list', () => {
    const guide = (page: HTMLElement) =>
      Array.from(page.querySelectorAll('button')).find(
        (button) => button.textContent?.trim() === 'Guide',
      );
    const mine = open();
    answer(mine.api.calls.report, AISHA_REPORT);
    mine.settle();
    expect(guide(mine.page)).toBeDefined();
    guide(mine.page)?.click();
    mine.settle();
    expect(mine.page.querySelector('app-report-guide')).not.toBeNull();

    TestBed.resetTestingModule();
    const team = open('team');
    answer(team.api.calls.report, AISHA_REPORT);
    team.settle();
    expect(guide(team.page)).toBeUndefined();
  });

  it('leads back to Team reports for a report opened from the team list', () => {
    const { api, page, settle } = open('team');

    answer(api.calls.report, AISHA_REPORT);
    settle();

    expect(crumbs(page)).toEqual([['Team reports', '/reports/team']]);
    expect(words(page.querySelector('app-breadcrumbs'))).toContain(
      AISHA_REPORT.ratee.displayName,
    );
  });

  it('a report not released is said kindly, with the way back, and the availability is read again', () => {
    const { api, page, settle } = open();
    TestBed.inject(REPORTS_TO_READ).set({ own: true, team: false });

    refuse(api.calls.report, 'REPORT_NOT_RELEASED');
    settle();

    expect(words(page.querySelector('h1'))).toBe(
      'This report has not been released yet.',
    );
    expect(page.querySelector('.ways button')).toBeNull();
    expect(page.querySelector('.ways a')?.getAttribute('href')).toBe(
      '/reports',
    );
    expect(api.calls.mine).toHaveLength(1);
    expect(api.calls.team).toHaveLength(1);
  });

  it('a failure nobody foresaw offers Try again and the reference', () => {
    const { api, page, settle } = open();

    refuse(api.calls.report, 'INTERNAL_ERROR');
    settle();

    expect(words(page.querySelector('.refused'))).toContain('req-9');
    (page.querySelector('.ways button') as HTMLButtonElement).click();
    expect(api.calls.report).toHaveLength(2);
  });
  it('a report the reader may not read says who can, and leads to a list they have', () => {
    const { api, page, settle } = open('team');
    TestBed.inject(REPORTS_TO_READ).set({ own: true, team: false });

    refuse(api.calls.report, 'FORBIDDEN');
    settle();

    expect(words(page.querySelector('h1'))).toBe(
      'This report is not available to you.',
    );
    expect(words(page.querySelector('.refused'))).toContain(
      'Only the person it is about, their manager and the administrators can read it.',
    );
    expect(page.querySelector('.ways button')).toBeNull();
    expect(page.querySelector('.ways a')?.getAttribute('href')).toBe(
      '/reports',
    );
    expect(words(page.querySelector('.ways a'))).toBe('Back to My reports');
    expect(crumbs(page)).toEqual([['My reports', '/reports']]);
  });

  it('keeps the way back to Team reports for a manager who has a team list', () => {
    const { api, page, settle } = open('team');
    TestBed.inject(REPORTS_TO_READ).set({ own: false, team: true });

    refuse(api.calls.report, 'FORBIDDEN');
    settle();

    expect(page.querySelector('.ways a')?.getAttribute('href')).toBe(
      '/reports/team',
    );
  });
});
