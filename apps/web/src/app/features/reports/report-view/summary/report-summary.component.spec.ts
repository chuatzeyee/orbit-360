import type { RateeReportDetail } from '@orbit360/contract';
import { NEUE_REPORTS } from '../../neue-view/testing/neue-reports';
import { ONE_TO_FIVE, reportOf } from '../testing/report-builder';
import {
  AISHA_REPORT,
  AISHA_WITH_THREE_COMMENTS,
  BEN_REPORT,
  GITA_REPORT,
  NOTHING_TO_SHOW_REPORT,
  SELF_ONLY_REPORT,
  TWO_GROUPS_REPORT,
  TWO_SCALES_REPORT,
} from '../testing/report-fixtures';
import { laidOut, render, words, wordsOf } from '../testing/render';
import { ReportSummaryComponent } from './report-summary.component';

const summary = (report: RateeReportDetail) =>
  render(ReportSummaryComponent, { report });

const EVERY_REPORT = [
  AISHA_REPORT,
  AISHA_WITH_THREE_COMMENTS,
  BEN_REPORT,
  GITA_REPORT,
  NOTHING_TO_SHOW_REPORT,
  SELF_ONLY_REPORT,
  TWO_GROUPS_REPORT,
  TWO_SCALES_REPORT,
  ...Object.values(NEUE_REPORTS),
];

/** A report like Aisha's, with whatever her peers gave: they are under their minimum, so nothing of it may show. */
const aishaWithPeers = (
  ratings: readonly number[],
  comments: readonly string[],
): RateeReportDetail =>
  reportOf({
    ratee: AISHA_REPORT.ratee,
    recordedManager: AISHA_REPORT.recordedManager,
    groups: AISHA_REPORT.groups,
    questions: [
      {
        type: 'RATING',
        title: 'Communicates clearly',
        text: 'This person communicates clearly.',
        category: 'Communication',
        scale: ONE_TO_FIVE,
        ratings: {
          SELF: [4],
          MANAGER: [3],
          PEER: ratings,
          DIRECT_REPORT: [4, 5, 3, 4],
        },
      },
      {
        type: 'TEXT',
        title: 'What to do more of',
        text: 'What should this person do more of?',
        category: 'Communication',
        comments: {
          SELF: ['Make more time to coach the newer engineers.'],
          PEER: comments,
        },
      },
    ],
  });

describe('ReportSummaryComponent', () => {
  it('shows the overall figure as the server’s text with its scale, the self figure and the difference', () => {
    const page = summary(AISHA_REPORT);

    expect(words(page.querySelector('[data-figure="overall"]'))).toBe(
      '3.8 out of 5',
    );
    expect(words(page.querySelector('[data-figure="self"]'))).toBe('Self 4.0');
    expect(words(page.querySelector('.difference'))).toBe(
      'Difference 0.2 others lower',
    );
    expect(wordsOf(page, '.said')).toEqual(
      laidOut(AISHA_REPORT, 'SUMMARY').sentences.slice(0, 1),
    );
  });

  it('shows a figure’s text character for character', () => {
    const sent = laidOut(AISHA_REPORT, 'SUMMARY');
    const page = summary({
      ...AISHA_REPORT,
      layout: {
        ...AISHA_REPORT.layout,
        blocks: AISHA_REPORT.layout.blocks.map((block) =>
          block === sent
            ? {
                ...sent,
                others: { outcome: 'RELEASED', text: '3.849', band: null },
              }
            : block,
        ),
      },
    });

    expect(words(page.querySelector('[data-figure="overall"] .n'))).toBe(
      '3.849',
    );
  });

  it('says who responded, a group not shown in words with its reason and no number of its own', () => {
    const rows = wordsOf(summary(AISHA_REPORT), '.groups li');

    expect(rows).toEqual([
      'Self 1 response',
      'Manager 1 response, Farah Irwin',
      'Peers Not shown Fewer than three peers responded, so nothing from this group is shown.',
      'Direct reports 4 responses',
    ]);
  });

  it('renders no digit for a group that is not shown', () => {
    for (const report of EVERY_REPORT) {
      const held = summary(report).querySelectorAll(
        '.groups li[data-state="NOT_SHOWN"]',
      );
      for (const row of Array.from(held)) {
        expect(words(row)).not.toMatch(/\d/);
      }
    }
  });

  it('renders the same text for two reports that differ only in what a group under its minimum gave', () => {
    const nobody = aishaWithPeers([], []);
    const two = aishaWithPeers([1, 2], ['Listen before deciding.', 'Slow down.']);

    expect(words(summary(two))).toBe(words(summary(nobody)));
    expect(words(summary(two))).not.toMatch(/Listen before|Slow down/);
    // 3.6 would be the average of all eight ratings, from which the peers' could be found.
    expect(words(summary(AISHA_REPORT))).not.toMatch(
      /\b3\.6\b|\b2 (responses|answers)\b/,
    );
  });

  it('draws a bar a section with its figure, and no bar where the figure is not shown', () => {
    const page = summary(NEUE_REPORTS.full);
    // A section that asks for no rating is not a row.
    const unrated = new Set(
      (NEUE_REPORTS.full.combined?.categories ?? [])
        .filter((category) => category.questionCount === 0)
        .map((category) => category.category),
    );
    const sent = {
      rows: laidOut(NEUE_REPORTS.full, 'BY_COMPETENCY').rows.filter(
        (row) => !unrated.has(row.key),
      ),
    };
    const rows = Array.from(page.querySelectorAll('.bars li'));

    expect(rows).toHaveLength(sent.rows.length);
    for (const [at, row] of rows.entries()) {
      const others = sent.rows[at].others;
      expect(words(row.querySelector('.name'))).toBe(sent.rows[at].name);
      if (others.outcome === 'RELEASED') {
        expect(words(row.querySelector('.num'))).toBe(others.text);
        expect(row.querySelector('.track i')).not.toBeNull();
      } else {
        expect(row.querySelector('.track')).toBeNull();
      }
    }
  });

  it('gives strengths and areas to grow a panel each, with the server’s sentences', () => {
    const page = summary(NEUE_REPORTS.full);
    const sent = laidOut(NEUE_REPORTS.full, 'HIGHLIGHTS').items;

    expect(wordsOf(page, '.strengths li')).toEqual(
      sent
        .filter((item) => item.kind === 'HIGHEST')
        .map((item) => `${item.name} ${item.sentence}`),
    );
    expect(wordsOf(page, '.areas li')).toEqual(
      sent
        .filter((item) => item.kind === 'LOWEST')
        .map((item) => `${item.name} ${item.sentence}`),
    );
  });

  it('with nothing to show: the one statement, who responded, and no figure, bar or zero', () => {
    const page = summary(NOTHING_TO_SHOW_REPORT);

    expect(words(page.querySelector('.nothing .statement'))).toBe(
      'There is nothing to show for Harlan Zeller in this cycle.',
    );
    expect(page.querySelectorAll('.big, .bars, .hl, .gauge')).toHaveLength(0);
    expect(page.querySelectorAll('.groups li')).toHaveLength(4);
    expect(words(page)).not.toMatch(/\b0(\.0)?\b/);
  });

  it('with only the self-assessment: no overall figure, and the groups under their minimum are not shown', () => {
    const page = summary(SELF_ONLY_REPORT);

    expect(page.querySelector('[data-figure="overall"] .n')).toBeNull();
    expect(page.querySelector('.gauge')).toBeNull();
    expect(wordsOf(page, '.groups li').join(' | ')).toContain('Not shown');
  });

  it.each(EVERY_REPORT)(
    'never says score, grade, rank, withheld, suppressed or threshold (%#)',
    (each) => {
      expect(words(summary(each))).not.toMatch(
        /\b(score|grade|rank|ranking|withheld|suppressed|threshold)\b/i,
      );
    },
  );

  it.each(EVERY_REPORT)('names every panel by its heading (%#)', (each) => {
    const page = summary(each);

    for (const panel of Array.from(page.querySelectorAll('section'))) {
      const heading = page.querySelector(
        `#${panel.getAttribute('aria-labelledby')}`,
      );
      expect(panel.contains(heading)).toBe(true);
      expect(words(heading)).not.toBe('');
    }
    expect(page.querySelectorAll('h1')).toHaveLength(0);
  });
});
