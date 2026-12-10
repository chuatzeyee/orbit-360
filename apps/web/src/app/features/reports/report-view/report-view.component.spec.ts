import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type {
  RateeReportDetail,
  ReportBlockView,
  ReportLayout,
} from '@orbit360/contract';
import { LOOK_KEY } from '../../../core/theme/look.service';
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

/** A report whose layout the server is pretended to have sent otherwise. */
function withLayout(
  report: RateeReportDetail,
  change: (layout: ReportLayout) => ReportLayout,
): RateeReportDetail {
  return { ...report, layout: change(report.layout) };
}

/** Every block of the layout, with one kind given another body. */
function changing<K extends ReportBlockView['kind']>(
  kind: K,
  change: (
    block: Extract<ReportBlockView, { kind: K }>,
  ) => Extract<ReportBlockView, { kind: K }>,
): (layout: ReportLayout) => ReportLayout {
  return (layout) => ({
    ...layout,
    blocks: layout.blocks.map((block) =>
      block.kind === kind
        ? change(block as Extract<ReportBlockView, { kind: K }>)
        : block,
    ),
  });
}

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

    it('shows 3.8 out of 5 with its sentence', () => {
      const overall = view(AISHA_REPORT).querySelector('app-overall-figure');

      expect(words(overall)).toBe(
        '3.8 out of 5 The average rating from the manager and four direct reports, on one question. The self-rating is 4.0. Peers are not included.',
      );
    });

    it('draws the peers’ column as the not-shown block, in its own place', () => {
      const matrix = view(AISHA_REPORT).querySelector('app-by-rater-group');
      const heads = wordsOf(matrix as Element, 'thead th').slice(1);

      expect(heads).toEqual([
        'Self: 1 response',
        'Manager: 1 response, Farah Irwin',
        'Peers: Not shown',
        'Direct reports: 4 responses',
      ]);
      expect(wordsOf(matrix as Element, '.mx-whole app-not-shown p')).toEqual([
        'Not shown',
        'Fewer than three peers responded, so nothing from this group is shown.',
      ]);
    });

    it('shows two comments and two notices, although four anonymous comments exist', () => {
      const comments = view(AISHA_REPORT).querySelector(
        'app-comments',
      ) as Element;

      expect(wordsOf(comments, '.comment')).toEqual([
        'Make more time to coach the newer engineers.',
        'Share the reasoning behind a decision as well as the decision.',
      ]);
      expect(comments.querySelectorAll('app-not-shown')).toHaveLength(2);
    });

    it('says "Peers: Not shown" with no number', () => {
      const lines = wordsOf(
        view(AISHA_REPORT).querySelector('app-who-responded') as Element,
        '.rr-l',
      );

      expect(lines).toEqual([
        'Self: 1 response',
        'Manager: 1 response, Farah Irwin',
        'Peers: Not shown',
        'Direct reports: 4 responses',
      ]);
    });

    it('holds nothing of the peers’ ratings or comments anywhere', () => {
      const all = words(view(AISHA_REPORT));

      // 3.6 would be the average of all eight ratings, from which the peers' could be found.
      expect(all).not.toMatch(/\b3\.6\b|\b2 (responses|comments|answers)\b/);
    });
  });

  describe('the parts, and their order', () => {
    it('names each part by its heading, in the order of the accepted design', () => {
      expect(wordsOf(view(TWO_SCALES_REPORT), 'h1, h2')).toEqual([
        'Tansy Wynn Lowe',
        'Highlights',
        'Who responded',
        'By category',
        'By rater group',
        'Spread of ratings',
        'Question by question',
        'Comments',
        'How anonymity works in this report',
      ]);
    });

    it('makes each part a region named by its heading', () => {
      const report = view(TWO_SCALES_REPORT);

      for (const region of Array.from(
        report.querySelectorAll('[role="region"]'),
      )) {
        const heading = report.querySelector(
          `#${region.getAttribute('aria-labelledby')}`,
        );
        expect(heading?.tagName).toBe('H2');
      }
      expect(report.querySelectorAll('[role="region"]')).toHaveLength(8);
    });

    it('gives every table a caption and header cells with their scope', () => {
      const report = view(TWO_SCALES_REPORT);

      for (const table of Array.from(report.querySelectorAll('table'))) {
        expect(table.querySelector('caption')).not.toBeNull();
        for (const head of Array.from(table.querySelectorAll('th'))) {
          expect(head.getAttribute('scope')).toMatch(/^(col|row|rowgroup)$/);
        }
      }
    });

    it('hides every drawing from assistive technology, each beside its figure in text', () => {
      const report = view(TWO_SCALES_REPORT);

      for (const drawing of Array.from(
        report.querySelectorAll('.meter, .track, .rr-ring, svg'),
      )) {
        expect(drawing.closest('[aria-hidden="true"]')).not.toBeNull();
      }
    });
  });

  describe('drawn from the layout the server sends', () => {
    it('names the template the report was built with in its head', () => {
      expect(words(view(AISHA_REPORT).querySelector('.template-line'))).toBe(
        'Built with Standard report, version 1',
      );
    });

    it('draws the chips the head is sent, each leading to its block', () => {
      const report = view(
        withLayout(
          AISHA_REPORT,
          changing('HEAD', (head) => ({
            ...head,
            chips: [
              { label: 'Comments', blockIndex: head.chips[4].blockIndex },
            ],
          })),
        ),
      );

      expect(wordsOf(report, '.chips a')).toEqual(['Comments']);
    });

    it('draws no block the layout leaves out, whatever the figures hold', () => {
      const report = view(
        withLayout(TWO_SCALES_REPORT, (layout) => ({
          ...layout,
          blocks: layout.blocks.filter((block) => block.kind !== 'HIGHLIGHTS'),
        })),
      );

      expect(wordsOf(report, 'h2')).not.toContain('Highlights');
      expect(report.querySelector('app-who-responded')).not.toBeNull();
    });

    it('the highlights’ note and "no gap" line are the words the server sends, never a gap of its own', () => {
      const report = view(
        withLayout(
          TWO_SCALES_REPORT,
          changing('HIGHLIGHTS', (highlights) => ({
            ...highlights,
            items: highlights.items.filter(
              (item) => item.kind === 'HIGHEST' || item.kind === 'LOWEST',
            ),
            note: 'Categories where self and others differ by 0.5 or more.',
            noGap: 'No gap of 0.5 or more between self and others.',
          })),
        ),
      );
      const text = words(report);

      expect(text).toContain(
        'Categories where self and others differ by 0.5 or more.',
      );
      expect(text).toContain('No gap of 0.5 or more between self and others.');
      expect(text).not.toContain('1.0 or more');
    });

    it('no "no gap" line where the server sends none', () => {
      const report = view(
        withLayout(
          TWO_SCALES_REPORT,
          changing('HIGHLIGHTS', (highlights) => ({
            ...highlights,
            noGap: null,
          })),
        ),
      );

      expect(words(report)).not.toContain('No gap of');
    });

    it('shows the summary’s figures as the text it is sent, and rounds nothing', () => {
      const report = view(
        withLayout(
          AISHA_REPORT,
          changing('SUMMARY', (summary) => ({
            ...summary,
            others: { outcome: 'RELEASED', text: '3.85', band: null },
            difference: {
              text: '0.15',
              direction: 'SELF_ABOVE',
              words: 'others lower',
            },
          })),
        ),
      );

      expect(words(report.querySelector('.fig-xl'))).toBe('3.85');
      expect(words(report.querySelector('.delta'))).toBe('0.15');
    });

    it('shows a share of the spread as the text it is sent', () => {
      const report = view(
        withLayout(
          AISHA_REPORT,
          changing('SPREAD', (spread) => ({
            ...spread,
            values: spread.values.map((value) => ({
              ...value,
              shareText: '58%',
            })),
          })),
        ),
      );

      for (const share of wordsOf(report, '.hist-share')) {
        expect(share).toBe('58%');
      }
    });

    it('shows each category’s and each question’s figures as the text they are sent', () => {
      const report = view(
        withLayout(AISHA_REPORT, (layout) =>
          changing('QUESTION_BY_QUESTION', (block) => ({
            ...block,
            rows: block.rows.map((row) => ({
              ...row,
              groups: row.groups.map((group) =>
                group.outcome === 'RELEASED'
                  ? { ...group, text: '4.25' }
                  : group,
              ),
            })),
          }))(
            changing('BY_COMPETENCY', (block) => ({
              ...block,
              rows: block.rows.map((row) => ({
                ...row,
                others: { outcome: 'RELEASED', text: '3.75', band: null },
              })),
            }))(layout),
          ),
        ),
      );

      expect(wordsOf(report, 'app-by-category .plot-val')).toContain('3.75');
      expect(words(report.querySelector('app-question-by-question'))).toContain(
        '4.25',
      );
    });
  });

  describe('what is not there', () => {
    it('never mentions a group the cycle does not use', () => {
      expect(words(view(TWO_GROUPS_REPORT))).not.toMatch(
        /peer|direct report|not shown/i,
      );
    });

    it('with nothing to show: says so, who responded and how anonymity works, and no table, figure or zero', () => {
      const report = view(NOTHING_TO_SHOW_REPORT);

      expect(words(report.querySelector('.nothing'))).toBe(
        'There is nothing to show for Harlan Zeller in this cycle.',
      );
      expect(wordsOf(report, 'h2')).toEqual([
        'Who responded',
        'How anonymity works in this report',
      ]);
      expect(wordsOf(report, '.rr-l')).toEqual([
        'Self: No self-assessment was submitted.',
        "Manager: No manager's feedback was submitted.",
        'Peers: Not shown',
        'Direct reports: Not shown',
      ]);
      expect(
        report.querySelector('table, .rr-ring, .track, .meter, .fig-xl'),
      ).toBeNull();
      expect(words(report)).not.toMatch(/\b0\b|nobody responded/i);
    });

    it('with only the self-assessment: no overall average, the manager’s place says none was submitted, peers are not shown', () => {
      const report = view(SELF_ONLY_REPORT);

      expect(report.querySelector('.fig-xl')).toBeNull();
      expect(words(report.querySelector('app-overall-figure'))).toBe(
        'No rating from anyone else can be shown. The self-rating is 4.0.',
      );
      expect(report.querySelector('app-rating-spread')).toBeNull();
      expect(wordsOf(report, '.mx-whole')).toEqual([
        "Manager No manager's feedback was submitted.",
        'Peers Not shown Fewer than three peers responded, so nothing from this group is shown.',
        'Direct reports Not shown Fewer than three direct reports responded, so nothing from this group is shown.',
      ]);
    });

    it('draws a group in which nobody was asked exactly as one below its minimum', () => {
      const notices = (report: RateeReportDetail) =>
        wordsOf(view(report), '.mx-whole app-not-shown');

      expect(notices(GITA_REPORT)[0]).toBe(notices(AISHA_REPORT)[0]);
    });
  });

  describe('every fixture', () => {
    it('never says score, grade, rank or ranking', () => {
      for (const report of EVERY_REPORT) {
        expect(words(view(report))).not.toMatch(
          /\b(score|grade|rank|ranking)s?\b/i,
        );
      }
    });

    it('never says withheld, suppressed or threshold', () => {
      for (const report of EVERY_REPORT) {
        expect(words(view(report))).not.toMatch(
          /withheld|suppressed|threshold/i,
        );
      }
    });

    it('gives a not-shown notice no number at all', () => {
      for (const report of EVERY_REPORT) {
        for (const notice of wordsOf(view(report), 'app-not-shown')) {
          expect(notice).not.toMatch(/\d/);
        }
      }
    });

    it('has exactly one main heading', () => {
      for (const report of EVERY_REPORT) {
        expect(view(report).querySelectorAll('h1')).toHaveLength(1);
      }
    });
  });

  describe('on a device set behind product time', () => {
    const device = process.env['TZ'];

    beforeAll(() => {
      process.env['TZ'] = 'America/Los_Angeles';
    });

    afterAll(() => {
      if (device === undefined) {
        delete process.env['TZ'];
      } else {
        process.env['TZ'] = device;
      }
    });

    it('shows the date the cycle closed as 26 Jun 2026, and the time in product time', () => {
      // On this device the cycle closed on the 25th; the report says the product's date.
      expect(new Date(AISHA_REPORT.cycle.closedAt).getDate()).toBe(25);

      const report = view(AISHA_REPORT);

      expect(words(report.querySelector('.report-head .lede'))).toContain(
        'closed 26 Jun 2026',
      );
      expect(words(report.querySelector('.computed'))).toBe(
        'Results computed 26 Jun 2026, 14:32',
      );
    });
  });

  describe('the look', () => {
    afterEach(() => {
      localStorage.removeItem(LOOK_KEY);
      document.documentElement.removeAttribute('data-look');
    });

    it('draws the Instrument composition under the Instrument look, and no Luminous cover', () => {
      localStorage.setItem(LOOK_KEY, 'instrument');
      const report = view(AISHA_REPORT);

      expect(report.querySelector('app-instrument-report')).not.toBeNull();
      expect(
        report.querySelector('app-report-head, .report, .chips'),
      ).toBeNull();
      expect(wordsOf(report, 'h1')).toEqual(['Aisha Redfern']);
    });

    it('draws the Luminous composition otherwise, and nothing of Instrument', () => {
      localStorage.setItem(LOOK_KEY, 'luminous');
      const report = view(AISHA_REPORT);

      expect(report.querySelector('app-report-head')).not.toBeNull();
      expect(report.querySelector('app-instrument-report')).toBeNull();
    });

    it('projects what the page sets beside the report into the Instrument head', () => {
      localStorage.setItem(LOOK_KEY, 'instrument');

      @Component({
        imports: [ReportViewComponent],
        template: `
          <app-report-view [report]="report">
            <p appReportBeside>The way to export</p>
          </app-report-view>
        `,
      })
      class Host {
        readonly report = AISHA_REPORT;
      }

      const fixture = TestBed.createComponent(Host);
      fixture.detectChanges();

      expect(
        words(
          fixture.nativeElement.querySelector('app-instrument-head .actions'),
        ),
      ).toBe('The way to export');
    });
  });

  it('projects what the page sets beside the report at the right of its cover', () => {
    @Component({
      imports: [ReportViewComponent],
      template: `
        <app-report-view [report]="report">
          <p appReportBeside>The way to export</p>
        </app-report-view>
      `,
    })
    class Host {
      readonly report = AISHA_REPORT;
    }

    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;

    expect(words(page.querySelector('.report-head .cover-acts'))).toBe(
      'The way to export',
    );
  });
});
