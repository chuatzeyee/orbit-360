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

/** The words a person sees: a figure that counts is written once more for a screen reader, out of sight. */
function seen(element: Element | null): string {
  const copy = element?.cloneNode(true) as Element | undefined;
  copy?.querySelectorAll('.vh').forEach((hidden) => hidden.remove());
  return words(copy);
}

const pageOf = (report: HTMLElement, key: string): Element =>
  report.querySelector(`.dv-doc__page[data-key="${key}"]`) as Element;

describe('ReportViewComponent', () => {
  afterEach(() =>
    document.querySelectorAll('.nv-print').forEach((el) => el.remove()),
  );

  describe('Aisha, cycle A', () => {
    it('opens with her name as the one main heading, then the cycle, the date it closed and when the results were computed', () => {
      const report = view(AISHA_REPORT);

      expect(wordsOf(report, 'h1')).toEqual(['Aisha Redfern']);
      expect(words(report.querySelector('.report-head .lede'))).toBe(
        'Engineering Manager, Human Resources (HRD), Mid-year 360 review 2026, closed 26 Jun 2026',
      );
      expect(words(report.querySelector('.computed'))).toBe(
        'Results computed 26 Jun 2026, 14:32',
      );
    });

    it('draws every page of the design in order, each a region named by its title', () => {
      const report = view(AISHA_REPORT);
      const pages = Array.from(report.querySelectorAll('.dv-doc__page'));

      expect(pages.map((page) => page.getAttribute('data-key'))).toEqual(
        AISHA_REPORT.design.pages.map(({ key }) => key),
      );
      for (const page of pages) {
        const title = report.querySelector(
          `#${page.getAttribute('aria-labelledby')}`,
        );
        expect(page.contains(title)).toBe(true);
      }
    });

    it('shows 3.8 out of 5 with its sentence', () => {
      const overall = pageOf(view(AISHA_REPORT), 'overall');

      expect(seen(overall.querySelector('.dv-big__figure'))).toBe(
        '3.8 out of 5',
      );
      expect(words(overall.querySelector('.dv-big__said'))).toBe(
        'The average rating from the manager and four direct reports, on one question. The self-rating is 4.0. Peers are not included.',
      );
    });

    it('says the peers are not shown with no number, among who responded', () => {
      const rows = Array.from(
        pageOf(view(AISHA_REPORT), 'how-to-read').querySelectorAll(
          '.nv-groups tbody tr',
        ),
        seen,
      );

      expect(rows).toEqual([
        'Self 1',
        'Manager 1',
        'PeersFewer than three responded Not shown',
        'Direct reports 4',
      ]);
    });

    it('shows two comments, although four anonymous comments exist', () => {
      expect(wordsOf(view(AISHA_REPORT), 'app-neue-quote')).toEqual([
        'Make more time to coach the newer engineers.',
        'Share the reasoning behind a decision as well as the decision.',
      ]);
    });

    it('holds nothing of the peers’ ratings or comments anywhere', () => {
      const all = words(view(AISHA_REPORT));

      // 3.6 would be the average of all eight ratings, from which the peers' could be found.
      expect(all).not.toMatch(/\b3\.6\b|\b2 (responses|comments|answers)\b/);
    });
  });

  describe('what it is drawn from', () => {
    it('draws a chip a chapter that has a name, each leading to its first page', () => {
      const report = view(TWO_SCALES_REPORT);
      const { chapters, pages } = TWO_SCALES_REPORT.design;
      const named = chapters.filter(({ name }) => name);

      expect(wordsOf(report, '.chips a')).toEqual(
        named.map(({ name }) => name),
      );
      expect(
        Array.from(report.querySelectorAll('.chips a'), (chip) =>
          chip.getAttribute('href'),
        ),
      ).toEqual(named.map(({ start }) => `#page-${pages[start].key}`));
      for (const { start } of named) {
        expect(
          report.querySelector(`#page-${pages[start].key}`),
        ).not.toBeNull();
      }
    });

    it('takes the focus to the title of the page a chip leads to', () => {
      const report = view(TWO_SCALES_REPORT);
      document.body.appendChild(report);
      Element.prototype.scrollIntoView ??= () => undefined;
      const chip = report.querySelectorAll<HTMLElement>('.chips a')[1];

      chip.click();

      const key = chip.getAttribute('href')?.replace('#page-', '');
      expect(document.activeElement?.id).toBe(`nv-t-${key}`);
      report.remove();
    });

    it('draws a page no block the design does not hold: an emptied design is an empty document', () => {
      const report = view({
        ...AISHA_REPORT,
        design: { ...AISHA_REPORT.design, chapters: [], pages: [] },
      });

      expect(report.querySelectorAll('.dv-doc__page')).toHaveLength(0);
      expect(words(report.querySelector('.dv-doc'))).toBe('');
    });

    it('shows a figure as the text the design’s block holds, and rounds nothing', () => {
      const design = AISHA_REPORT.design;
      const report = view({
        ...AISHA_REPORT,
        design: {
          ...design,
          pages: design.pages.map((page) => ({
            ...page,
            blocks: page.blocks.map((block) =>
              block.kind === 'BIG_NUMBER' && block.cell.outcome === 'RELEASED'
                ? { ...block, cell: { ...block.cell, text: '3.849' } }
                : block,
            ),
          })),
        },
      });

      expect(
        seen(
          pageOf(report, 'overall').querySelector('.dv-big__figure .nv-num'),
        ),
      ).toBe('3.849');
    });
  });

  describe('what is not there', () => {
    it('with nothing to show: says so, and no table of figures, quotation or zero', () => {
      const report = view(NOTHING_TO_SHOW_REPORT);
      const pages = words(report.querySelector('.dv-doc'));

      expect(pages).toContain(
        'There is nothing to show for Harlan Zeller in this cycle.',
      );
      expect(
        report.querySelectorAll('app-neue-quote, .dv-qs, .dv-big'),
      ).toHaveLength(0);
      expect(pages).not.toMatch(/\b0(\.0)?\b/);
    });

    it('with only the self-assessment: no overall average, and peers are not shown', () => {
      const report = view(SELF_ONLY_REPORT);

      expect(report.querySelector('.dv-big__figure .nv-num')).toBeNull();
      expect(wordsOf(report, '.nv-groups tbody tr').join(' | ')).toContain(
        'Not shown',
      );
    });

    it.each(EVERY_REPORT)(
      'gives a result that is not shown no number at all (%#)',
      (each) => {
        for (const held of wordsOf(view(each), 'app-dv-withheld')) {
          expect(held).toMatch(
            /^(Not shown|No rating|No response|No comment)$/,
          );
        }
      },
    );

    it.each(EVERY_REPORT)(
      'never says score, grade, rank, withheld, suppressed or threshold (%#)',
      (each) => {
        expect(words(view(each).querySelector('.dv-doc'))).not.toMatch(
          /\b(score|grade|rank|ranking|withheld|suppressed|threshold)\b/i,
        );
      },
    );

    it.each(EVERY_REPORT)('has exactly one main heading (%#)', (each) => {
      expect(view(each).querySelectorAll('h1')).toHaveLength(1);
    });
  });

  describe('on paper', () => {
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

    expect(words(page.querySelector('.report-head button'))).toBe('Export');
  });
});
