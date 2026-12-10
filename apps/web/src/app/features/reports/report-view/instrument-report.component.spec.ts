import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { RateeReportDetail } from '@orbit360/contract';
import { InstrumentReportComponent } from './instrument-report.component';
import {
  AISHA_REPORT,
  BEN_REPORT,
  GITA_REPORT,
  NOTHING_TO_SHOW_REPORT,
  SELF_ONLY_REPORT,
  TWO_GROUPS_REPORT,
  TWO_SCALES_REPORT,
} from './testing/report-fixtures';
import { render, words, wordsOf } from './testing/render';

const view = (report: RateeReportDetail) =>
  render(InstrumentReportComponent, { report });
const cards = (report: RateeReportDetail) =>
  render(InstrumentReportComponent, { report, summary: 'cards' });

describe('InstrumentReportComponent', () => {
  describe('the head', () => {
    it('says the reviewee’s name as the one title, then the role and cycle, the release, the responses and the computed date', () => {
      const report = view(AISHA_REPORT);

      expect(wordsOf(report, 'h1')).toEqual(['Aisha Redfern']);
      expect(wordsOf(report, 'app-instrument-head .sub span')).toEqual([
        'Engineering Manager, Human Resources (HRD), Mid-year 360 review 2026, closed 26 Jun 2026',
        'Not released',
        '6 responses counted',
        'Results computed 26 Jun 2026, 14:32',
        'Built with Standard report, version 1',
      ]);
    });

    it('leads with the tabs the layout’s chips give, named as sections', () => {
      const report = view(AISHA_REPORT);
      const tabs = report.querySelector('nav.tabs');

      expect(tabs?.getAttribute('aria-label')).toBe('Report sections');
      expect(wordsOf(report, '.tabs a')).toEqual([
        'Summary',
        'Categories',
        'Questions',
        'Comments',
        'Anonymity',
      ]);
    });

    it('projects what the page sets beside the report into the head’s actions', () => {
      @Component({
        imports: [InstrumentReportComponent],
        template: `
          <app-instrument-report [report]="report">
            <p>The way to export</p>
          </app-instrument-report>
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

  describe('the figures row', () => {
    it('shows the overall average and the self-rating as the text sent, with the sentence beneath', () => {
      const figures = wordsOf(view(AISHA_REPORT), '.figs > div');

      expect(figures[0]).toBe(
        'Overall, others 3.8 out of 5 The average rating from the manager and four direct reports, on one question. The self-rating is 4.0. Peers are not included.',
      );
      expect(figures[1]).toMatch(/^Self-rating 4\.0 out of 5/);
      expect(figures[2]).toBe('Responses 6 counted 2 written comments');
      expect(figures[3]).toBe('Groups shown 3 of 4 See the note below');
    });

    it('shows no figure and never a zero where no rating from anyone else can be shown', () => {
      const figures = wordsOf(view(SELF_ONLY_REPORT), '.figs > div');

      expect(figures[0]).toMatch(
        /^Overall, others No figure No rating from anyone else can be shown\./,
      );
      expect(
        view(SELF_ONLY_REPORT).querySelector(
          '.figs > div:first-child .fig:not(.none)',
        ),
      ).toBeNull();
    });
  });

  describe('the card composition (Instrument x Luminous)', () => {
    it('draws the four figures as panels, the overall figure first with a gauge filled as far as it sits on the scale', () => {
      const root = cards(AISHA_REPORT);
      const panels = root.querySelectorAll('.cards > .panel');

      expect(panels).toHaveLength(4);
      expect(wordsOf(root, '.cards > .panel .fig-label')).toEqual([
        'Overall, others',
        'Self-rating',
        'Responses',
        'Groups shown',
      ]);
      expect(root.querySelector('.figs')).toBeNull();
      const gauge = panels[0].querySelector('app-tick-dial');
      expect(gauge?.getAttribute('aria-label')).toBe(
        '3.8 out of 5, on the gauge',
      );
      expect(gauge?.querySelectorAll('line.t')).toHaveLength(40);
      expect(gauge?.querySelectorAll('line.t.on')).toHaveLength(28);
      expect(panels[1].querySelector('app-tick-dial')).toBeNull();
    });

    it('draws no gauge where no rating from anyone else can be shown', () => {
      expect(
        cards(SELF_ONLY_REPORT).querySelector('.cards app-tick-dial'),
      ).toBeNull();
    });

    it('leads with the highlights as panels edged in their band, the name in the display face, beside who responded', () => {
      // The first fixture whose layout sends highlights.
      const root = [AISHA_REPORT, BEN_REPORT, GITA_REPORT, TWO_GROUPS_REPORT]
        .map(cards)
        .find((drawn) => drawn.querySelector('.hl-card'));
      expect(root).toBeDefined();
      const bands = Array.from(root?.querySelectorAll('.hl-card') ?? []).map(
        (card) => card.getAttribute('data-band'),
      );

      expect(
        root
          ?.querySelector('.lead-cards > .panel:first-child h2')
          ?.textContent?.trim(),
      ).toBe('Highlights');
      expect(bands.length).toBeGreaterThan(0);
      expect(
        bands.every((band) =>
          ['strength', 'develop', 'hidden', 'blind'].includes(band ?? ''),
        ),
      ).toBe(true);
      expect(root?.querySelector('.hl-card .hl-name')).not.toBeNull();
    });

    it('shares the dial of responses counted among the shown groups in proportion, and says the total at its centre', () => {
      const root = cards(AISHA_REPORT);
      const dial = root.querySelector('.who-dial');

      expect(dial?.getAttribute('aria-label')).toBe('6 responses counted');
      expect(words(dial?.querySelector('.big'))).toBe('6');
      // Self 1, manager 1 and direct reports 4 of 6: 7, 7 and 27 of the 40 ticks, all filled.
      const tones = Array.from(dial?.querySelectorAll('line.t.on') ?? []).map(
        (tick) => tick.getAttribute('data-tone'),
      );
      expect(tones.filter((tone) => tone === 'self')).toHaveLength(7);
      expect(tones.filter((tone) => tone === 'manager')).toHaveLength(7);
      expect(tones.filter((tone) => tone === 'report')).toHaveLength(27);
      expect(tones.filter((tone) => tone === 'peer')).toHaveLength(0);
      expect(root.querySelector('.legend app-tick-strip')).toBeNull();
    });

    it('still draws the dot plot, on its own row after the highlights', () => {
      const root = cards(AISHA_REPORT);
      expect(root.querySelector('app-instrument-dot-plot')).not.toBeNull();
      expect(
        root.querySelector('.lead-cards app-instrument-dot-plot'),
      ).toBeNull();
    });
  });

  describe('who responded', () => {
    it('says each group’s line, the manager by name, and "Not shown" with no number', () => {
      expect(wordsOf(view(AISHA_REPORT), '.legend li')).toEqual([
        'Self: 1 response',
        'Manager: 1 response, Farah Irwin',
        'Peers: Not shown',
        'Direct reports: 4 responses',
      ]);
    });

    it('draws one tick strip for each shown group, hidden from assistive technology, and none for a group not shown', () => {
      const strips = view(AISHA_REPORT).querySelectorAll(
        '.legend app-tick-strip',
      );

      expect(strips).toHaveLength(3);
      for (const strip of Array.from(strips)) {
        expect(strip.getAttribute('aria-hidden')).toBe('true');
      }
      expect(
        view(AISHA_REPORT).querySelector('.legend .held app-tick-strip'),
      ).toBeNull();
    });
  });

  describe('the tabs', () => {
    // The test's document lays nothing out, so it has no way to scroll.
    const scroll = Element.prototype.scrollIntoView;
    beforeEach(() => {
      Element.prototype.scrollIntoView = vi.fn();
    });
    afterEach(() => {
      Element.prototype.scrollIntoView = scroll;
    });

    const tab = (report: HTMLElement, label: string): HTMLAnchorElement => {
      const found = Array.from(
        report.querySelectorAll<HTMLAnchorElement>('.tabs a'),
      ).find((link) => words(link) === label);
      if (!found) {
        throw new Error(`no tab named ${label}`);
      }
      return found;
    };

    it('jumps to the block a tab names, scrolling to it and taking focus to its heading', () => {
      const report = view(AISHA_REPORT);

      tab(report, 'Comments').click();

      const block = report.querySelector('app-comments[data-block]');
      expect(block).not.toBeNull();
      expect(block?.scrollIntoView).toHaveBeenCalledWith(
        expect.objectContaining({ block: 'start' }),
      );
      expect(document.activeElement).toBe(block?.querySelector('h2'));
    });
  });

  describe('the dot plot', () => {
    it('stands for "By rater group" with a row for each category and one for all questions', () => {
      const report = view(TWO_SCALES_REPORT);
      const plot = report.querySelector('app-instrument-dot-plot');

      expect(plot).not.toBeNull();
      expect(
        wordsOf(report, 'app-instrument-dot-plot tbody th').at(-1),
      ).toMatch(/^All \d+ questions/);
    });
  });

  describe('the panels', () => {

    it('names each part by its heading, the dot plot and its neighbours first, then the rest in the layout’s order', () => {
      expect(wordsOf(view(TWO_SCALES_REPORT), 'h2')).toEqual([
        'By rater group',
        'Who responded',
        'Highlights',
        'By category',
        'Spread of ratings',
        'Question by question',
        'Comments',
        'How anonymity works in this report',
      ]);
    });

    it('makes each panel a region named by its heading', () => {
      const report = view(TWO_SCALES_REPORT);

      for (const region of Array.from(
        report.querySelectorAll('[role="region"]'),
      )) {
        const heading = report.querySelector(
          `#${region.getAttribute('aria-labelledby')}`,
        );
        expect(heading?.tagName).toBe('H2');
      }
    });

    it('draws no icon tile anywhere', () => {
      for (const report of [
        AISHA_REPORT,
        TWO_SCALES_REPORT,
      ]) {
        const tiles = Array.from(view(report).querySelectorAll('.tile'));
        expect(tiles.every((tile) => tile.closest('.quiet'))).toBe(true);
      }
    });

    it('says the group kept private once, as a note', () => {
      const note = view(AISHA_REPORT).querySelector('.note.withheld');

      expect(note?.getAttribute('role')).toBe('note');
      expect(words(note)).toMatch(
        /^Peers not shown Fewer than three peers responded/,
      );
    });
  });

  describe('what is not there', () => {
    it('never mentions a group the cycle does not use', () => {
      expect(words(view(TWO_GROUPS_REPORT))).not.toMatch(
        /peer|direct report|not shown/i,
      );
    });

    it('with nothing to show: says so, who responded and how anonymity works, and no figure or zero', () => {
      const report = view(NOTHING_TO_SHOW_REPORT);

      expect(words(report.querySelector('.note.nothing'))).toBe(
        'There is nothing to show for Harlan Zeller in this cycle.',
      );
      expect(wordsOf(report, 'h2')).toEqual([
        'Who responded',
        'How anonymity works in this report',
      ]);
      expect(
        report.querySelector('.fig, app-instrument-dot-plot, app-tick-strip'),
      ).toBeNull();
      expect(words(report)).not.toMatch(/\b0\b/);
    });

    it('never says score, grade, rank, withheld, suppressed or threshold', () => {
      for (const report of [
        AISHA_REPORT,
        SELF_ONLY_REPORT,
        TWO_SCALES_REPORT,
      ]) {
        expect(words(view(report))).not.toMatch(
          /\b(score|grade|rank|ranking)s?\b|withheld|suppressed|threshold/i,
        );
      }
    });
  });
});
