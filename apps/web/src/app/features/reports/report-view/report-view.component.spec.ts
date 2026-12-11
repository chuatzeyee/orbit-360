import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { RateeReportDetail } from '@orbit360/contract';
import { ReportViewComponent } from './report-view.component';
import {
  AISHA_REPORT,
  AISHA_WITH_THREE_COMMENTS,
  BEN_REPORT,
  GITA_REPORT,
  NOTHING_TO_SHOW_REPORT,
  SELF_ONLY_REPORT,
  TWO_GROUPS_REPORT,
  TWO_SCALES_REPORT,
} from './testing/report-fixtures';
import { render, words, wordsOf } from './testing/render';
import { ReportViewChoiceService } from './view-choice/report-view-choice.service';

const view = (report: RateeReportDetail) =>
  render(ReportViewComponent, { report });

const EVERY_REPORT = [
  AISHA_REPORT,
  AISHA_WITH_THREE_COMMENTS,
  BEN_REPORT,
  GITA_REPORT,
  NOTHING_TO_SHOW_REPORT,
  SELF_ONLY_REPORT,
  TWO_GROUPS_REPORT,
  TWO_SCALES_REPORT,
];

describe('ReportViewComponent', () => {
  afterEach(() => {
    document.querySelectorAll('.nv-print').forEach((el) => el.remove());
    document.body.replaceChildren();
  });

  it('opens with the name as the one main heading, then the cycle, the date it closed and when the results were computed', () => {
    const report = view(AISHA_REPORT);

    expect(wordsOf(report, 'h1')).toEqual(['Aisha Redfern']);
    expect(words(report.querySelector('.report-head .lede'))).toBe(
      'Engineering Manager, Human Resources (HRD), Mid-year 360 review 2026, closed 26 Jun 2026',
    );
    expect(words(report.querySelector('.computed'))).toBe(
      'Results computed 26 Jun 2026, 14:32',
    );
  });

  it('is the summary of the report, and no page of the whole report', () => {
    const report = view(AISHA_REPORT);

    expect(report.querySelectorAll('app-report-summary')).toHaveLength(1);
    expect(words(report.querySelector('[data-figure="overall"]'))).toBe(
      '3.8 out of 5',
    );
    expect(
      report.querySelectorAll(
        '.dv-doc, .dv-doc__page, .chips, [role="radiogroup"], app-neue-quote',
      ),
    ).toHaveLength(0);
    // What people wrote is read in the whole report, not here.
    expect(words(report)).not.toContain('Make more time to coach');
  });

  it('offers View Report under the name, with nothing said beside it, and once more at the foot beside the way to paper', () => {
    const report = view(AISHA_REPORT);
    const primary = report.querySelectorAll('.btn.primary');

    expect(Array.from(primary, (button) => words(button))).toEqual([
      'View Report',
      'View Report',
    ]);
    expect(report.querySelector('.report-foot')?.contains(primary[1])).toBe(
      true,
    );
    // Flat, as every other filled button of the product: no gradient of its own.
    expect(report.querySelector('.btn.go')).toBeNull();
    expect(report.querySelector('.open-note')).toBeNull();
    expect(report.querySelector('.report-head')?.contains(primary[0])).toBe(
      true,
    );
  });

  it('opens the reel by hand on a press, out of the button it gives as the place to open from', () => {
    const report = view(AISHA_REPORT);
    const choice = TestBed.inject(ReportViewChoiceService);
    TestBed.tick();
    const button = report.querySelector<HTMLButtonElement>(
      '[data-act="view-report"]',
    );

    expect(choice.anchor()).toBe(button);
    expect(choice.view()).toBe('web');

    button?.click();

    expect(choice.view()).toBe('neue');
    expect(choice.takeByHand()).toBe(true);
  });

  it('takes the focus back to View Report when a reel that left it nowhere closes', () => {
    const report = view(AISHA_REPORT);
    document.body.append(report);
    const choice = TestBed.inject(ReportViewChoiceService);
    choice.choose('neue');
    TestBed.tick();
    (document.activeElement as HTMLElement | null)?.blur();

    choice.choose('web');
    TestBed.tick();

    expect(document.activeElement).toBe(
      report.querySelector('[data-act="view-report"]'),
    );
  });

  it('forgets its button when it is destroyed', () => {
    const fixture = TestBed.createComponent(ReportViewComponent);
    fixture.componentRef.setInput('report', AISHA_REPORT);
    fixture.detectChanges();
    TestBed.tick();
    const choice = TestBed.inject(ReportViewChoiceService);
    expect(choice.anchor()).not.toBeNull();

    fixture.destroy();

    expect(choice.anchor()).toBeNull();
  });

  it('says once where the report’s own design could not be read and the Standard stands in', () => {
    const report = view({
      ...AISHA_REPORT,
      template: {
        ...AISHA_REPORT.template,
        inPlaceOf: { name: 'Field notes', versionNumber: 3 },
      },
    });

    expect(words(report.querySelector('.stood-in'))).toContain(
      'Field notes version 3',
    );
    expect(view(AISHA_REPORT).querySelector('.stood-in')).toBeNull();
  });

  it.each(EVERY_REPORT)('has exactly one main heading (%#)', (each) => {
    expect(view(each).querySelectorAll('h1')).toHaveLength(1);
  });

  it.each(EVERY_REPORT)(
    'never says score, grade, rank, withheld, suppressed or threshold (%#)',
    (each) => {
      expect(words(view(each))).not.toMatch(
        /\b(score|grade|rank|ranking|withheld|suppressed|threshold)\b/i,
      );
    },
  );

  it.each(EVERY_REPORT)('names no view by a brand (%#)', (each) => {
    expect(words(view(each))).not.toMatch(/\bNeue\b|\bWeb\b/);
  });

  describe('on paper', () => {
    it('offers print at the foot of the summary, by the browser’s own print', () => {
      const printed = vi.spyOn(window, 'print').mockImplementation(() => undefined);
      const report = view(AISHA_REPORT);
      const button = Array.from(
        report.querySelectorAll<HTMLButtonElement>('.report-foot button'),
      ).find((each) => words(each) === 'Print or save as PDF');

      button?.click();

      expect(printed).toHaveBeenCalledTimes(1);
      printed.mockRestore();
    });

    it('draws no sheet until a print begins, then a sheet a page, and none once it has ended', () => {
      view(AISHA_REPORT);
      TestBed.tick();
      const paper = (): Element =>
        document.querySelector('.nv-print') as Element;

      expect(paper().parentElement).toBe(document.body);
      expect(paper().querySelectorAll('.nv-sheet')).toHaveLength(0);

      window.dispatchEvent(new Event('beforeprint'));
      expect(
        Array.from(paper().querySelectorAll('.nv-sheet .nv-scene'), (sheet) =>
          sheet.getAttribute('data-key'),
        ),
      ).toEqual(AISHA_REPORT.design.pages.map(({ key }) => key));
      // Nothing on a sheet is a control.
      expect(paper().hasAttribute('inert')).toBe(true);

      window.dispatchEvent(new Event('afterprint'));
      expect(paper().querySelectorAll('.nv-sheet')).toHaveLength(0);
    });
  });

  it('projects what the page sets beside the report at the right of its head', () => {
    @Component({
      imports: [ReportViewComponent],
      template: `<app-report-view [report]="report"
        ><button appReportBeside type="button">Export</button></app-report-view
      >`,
    })
    class Host {
      readonly report = AISHA_REPORT;
    }
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(words(page.querySelector('.report-head .cover-acts button'))).toBe(
      'Export',
    );
  });
});
