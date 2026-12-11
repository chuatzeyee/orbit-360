import type { RateeReportDetail } from '@orbit360/contract';
import { NEUE_REPORTS } from '../../neue-view/testing/neue-reports';
import {
  AISHA_REPORT,
  BEN_REPORT,
  NOTHING_TO_SHOW_REPORT,
  SELF_ONLY_REPORT,
  TWO_GROUPS_REPORT,
} from '../testing/report-fixtures';
import { laidOut } from '../testing/render';
import { reportSummary } from './report-summary';

/** The sections of the full report that ask for a rating. */
const RATED = new Set(
  (NEUE_REPORTS.full.combined?.categories ?? [])
    .filter((category) => category.questionCount > 0)
    .map((category) => category.category),
);

describe('the summary of a report', () => {
  describe('the overall figure', () => {
    it('is the text the server sends, character for character, with the top of its scale beside it', () => {
      const { overall } = reportSummary(AISHA_REPORT);
      const sent = laidOut(AISHA_REPORT, 'SUMMARY');

      expect(sent.others.outcome).toBe('RELEASED');
      expect(overall?.others).toEqual({
        kind: 'SHOWN',
        text: sent.others.outcome === 'RELEASED' ? sent.others.text : '',
      });
      expect(overall?.outOf).toBe('out of 5');
      expect(overall?.onScale).toBe(sent.othersOnScale);
    });

    it('rounds nothing: a text of any length is shown as it is', () => {
      const summary = laidOut(AISHA_REPORT, 'SUMMARY');
      const report: RateeReportDetail = {
        ...AISHA_REPORT,
        layout: {
          ...AISHA_REPORT.layout,
          blocks: AISHA_REPORT.layout.blocks.map((block) =>
            block === summary
              ? {
                  ...summary,
                  others: { outcome: 'RELEASED', text: '3.849', band: null },
                }
              : block,
          ),
        },
      };

      expect(reportSummary(report).overall?.others).toEqual({
        kind: 'SHOWN',
        text: '3.849',
      });
    });

    it('carries the server’s sentence on what the figure covers word for word, and the self figure beside the others’', () => {
      const { overall } = reportSummary(AISHA_REPORT);

      // The sentences after the first repeat the self-rating and the groups left out, which the card and the list show.
      expect(overall?.sentences).toEqual(
        laidOut(AISHA_REPORT, 'SUMMARY').sentences.slice(0, 1),
      );
      expect(overall?.self).toEqual({
        label: 'Self',
        figure: { kind: 'SHOWN', text: '4.0' },
      });
      expect(overall?.difference).toBe('0.2 others lower');
    });

    it('has no self where the reviewee did not answer about themselves, and no difference', () => {
      const { overall } = reportSummary(NEUE_REPORTS.noSelf);

      expect(overall?.self?.figure ?? { kind: 'NO_RATING' }).toEqual({
        kind: 'NO_RATING',
      });
      expect(overall?.difference).toBeNull();
    });

    it('has no figure, no scale and no gauge where only the self-assessment can be shown', () => {
      const { overall } = reportSummary(SELF_ONLY_REPORT);

      expect(overall?.others.kind).not.toBe('SHOWN');
      expect(overall?.outOf).toBeNull();
      expect(overall?.onScale).toBeNull();
    });
  });

  describe('a figure a section', () => {
    it('lists the sections in the report’s order, each with the server’s text and a bar on the main scale', () => {
      const { sections } = reportSummary(NEUE_REPORTS.full);
      const sent = {
        rows: laidOut(NEUE_REPORTS.full, 'BY_COMPETENCY').rows.filter((row) =>
          RATED.has(row.key),
        ),
      };

      expect(sent.rows.length).toBeGreaterThan(1);
      expect(sections?.rows.map((row) => row.name)).toEqual(
        sent.rows.map((row) => row.name),
      );
      for (const [at, row] of (sections?.rows ?? []).entries()) {
        const others = sent.rows[at].others;
        expect(row.figure).toEqual(
          others.outcome === 'RELEASED'
            ? { kind: 'SHOWN', text: others.text }
            : {
                kind: others.outcome === 'WITHHELD' ? 'NOT_SHOWN' : 'NO_RATING',
              },
        );
        if (row.figure.kind === 'SHOWN') {
          expect(row.share).toBeGreaterThan(0);
          expect(row.share).toBeLessThanOrEqual(1);
        } else {
          expect(row.share).toBeNull();
        }
      }
    });

    it('leaves out a section that asks for no rating, which has no figure to show or to withhold', () => {
      const all = laidOut(NEUE_REPORTS.full, 'BY_COMPETENCY').rows;
      const unrated = all.filter((row) => !RATED.has(row.key));
      const { sections } = reportSummary(NEUE_REPORTS.full);

      expect(unrated.length).toBeGreaterThan(0);
      expect(sections?.rows).toHaveLength(all.length - unrated.length);
      for (const row of unrated) {
        expect(sections?.rows.map((shown) => shown.key)).not.toContain(row.key);
      }
    });

    it.each([
      ['one section', NEUE_REPORTS.oneSection, 1],
      ['eight sections', NEUE_REPORTS.eightSections, 8],
    ])('holds %s', (_name, report, count) => {
      expect(reportSummary(report).sections?.rows).toHaveLength(count);
    });

    it('draws no bar for a section whose figure is not shown', () => {
      const sent = laidOut(NEUE_REPORTS.full, 'BY_COMPETENCY');
      const report: RateeReportDetail = {
        ...NEUE_REPORTS.full,
        layout: {
          ...NEUE_REPORTS.full.layout,
          blocks: NEUE_REPORTS.full.layout.blocks.map((block) =>
            block === sent
              ? {
                  ...sent,
                  rows: sent.rows.map((row, at) =>
                    at === 0
                      ? { ...row, others: { outcome: 'WITHHELD' } }
                      : row,
                  ),
                }
              : block,
          ),
        },
      };

      expect(reportSummary(report).sections?.rows[0]).toMatchObject({
        figure: { kind: 'NOT_SHOWN' },
        share: null,
      });
    });
  });

  describe('who responded', () => {
    it('gives a shown group its responses, the manager by name, and a group not shown no number but its minimum in words', () => {
      const { groups } = reportSummary(AISHA_REPORT);

      expect(
        groups.map(({ label, state, detail }) => [label, state, detail]),
      ).toEqual([
        ['Self', 'SHOWN', '1 response'],
        ['Manager', 'SHOWN', '1 response, Farah Irwin'],
        ['Peers', 'NOT_SHOWN', 'Not shown'],
        ['Direct reports', 'SHOWN', '4 responses'],
      ]);
      expect(groups[2].reason).toBe(
        'Fewer than three peers responded, so nothing from this group is shown.',
      );
    });

    it('never counts a group that is not shown: the line of counts is the server’s, of the shown groups', () => {
      const { counted } = reportSummary(AISHA_REPORT);
      const sent = laidOut(AISHA_REPORT, 'SUMMARY');

      expect(counted).toBe(
        `${sent.responses} responses, ${sent.groupsShown} of ${sent.groupsUsed} groups shown, ${sent.commentCount} comments`,
      );
      expect(sent.groupsShown).toBe(3);
    });

    it('says an identified group did not respond, in the product’s sentence', () => {
      const { groups } = reportSummary(SELF_ONLY_REPORT);

      expect(groups[1]).toMatchObject({
        state: 'NO_RESPONSE',
        detail: 'No response',
        reason: "No manager's feedback was submitted.",
      });
    });

    it('lists only the groups the cycle uses', () => {
      expect(
        reportSummary(TWO_GROUPS_REPORT).groups.map((group) => group.type),
      ).toEqual(['SELF', 'MANAGER']);
    });

    it('says a group is not shown once, on its own line, with the reason the report gives', () => {
      const held = reportSummary(BEN_REPORT).groups.filter(
        (group) => group.state === 'NOT_SHOWN',
      );

      expect(held.length).toBeGreaterThan(0);
      for (const group of held) {
        expect(group.reason).toBeTruthy();
      }
      expect(
        reportSummary(NEUE_REPORTS.full).groups.some(
          (group) => group.state === 'NOT_SHOWN',
        ),
      ).toBe(false);
    });
  });

  describe('strengths and areas to grow', () => {
    it('are the highest and the lowest of the report’s highlights, each with the server’s sentence', () => {
      const { strengths, areas } = reportSummary(NEUE_REPORTS.full);
      const sent = laidOut(NEUE_REPORTS.full, 'HIGHLIGHTS').items;
      const of = (kind: string) =>
        sent
          .filter((item) => item.kind === kind)
          .map(({ name, sentence }) => ({ name, sentence }));

      expect(strengths).toEqual(of('HIGHEST'));
      expect(areas).toEqual(of('LOWEST'));
      expect(strengths.length + areas.length).toBeGreaterThan(0);
    });

    it('are absent where the report carries no highlights', () => {
      const { strengths, areas } = reportSummary(NOTHING_TO_SHOW_REPORT);

      expect(strengths).toEqual([]);
      expect(areas).toEqual([]);
    });
  });

  it('with nothing to show: the server’s statement, who responded, and no figure of any kind', () => {
    const summary = reportSummary(NOTHING_TO_SHOW_REPORT);

    expect(summary.nothingToShow).toBe(
      'There is nothing to show for Harlan Zeller in this cycle.',
    );
    expect(summary.overall).toBeNull();
    expect(summary.sections).toBeNull();
    expect(summary.counted).toBeNull();
    expect(summary.groups.map((group) => group.state)).toEqual([
      'NO_RESPONSE',
      'NO_RESPONSE',
      'NOT_SHOWN',
      'NOT_SHOWN',
    ]);
  });
});
