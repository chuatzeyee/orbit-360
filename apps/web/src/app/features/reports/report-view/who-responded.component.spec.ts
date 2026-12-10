import type { ReportGroup } from '@orbit360/contract';
import {
  AISHA_REPORT,
  GITA_REPORT,
  NOTHING_TO_SHOW_REPORT,
  TWO_GROUPS_REPORT,
} from './testing/report-fixtures';
import { render, wordsOf } from './testing/render';
import { WhoRespondedComponent, ringArcs } from './who-responded.component';

const notShown = (
  raterGroupType: 'PEER' | 'DIRECT_REPORT',
  minimum: number,
): ReportGroup => ({
  raterGroupType,
  outcome: 'WITHHELD',
  reason: 'TOO_FEW_RESPONSES',
  minimum,
});

describe('ringArcs', () => {
  it('draws one segment for each response that is shown', () => {
    const arcs = ringArcs(AISHA_REPORT.groups);

    // Self 1, manager 1 and direct reports 4; the peers' quarter is a broken line.
    expect(arcs.filter((arc) => arc.shown)).toHaveLength(6);
    expect(arcs.filter((arc) => !arc.shown)).toHaveLength(10);
  });

  it('draws a group that is not shown the same whatever lies behind it', () => {
    // The entry of such a group holds no count, so there is none to draw.
    expect(ringArcs([notShown('PEER', 3)])).toEqual(
      ringArcs([notShown('PEER', 5)]),
    );
    expect(Object.keys(notShown('PEER', 3))).not.toContain('responseCount');
  });

  it('leaves the quarter of an identified group without a response empty', () => {
    expect(
      ringArcs([{ raterGroupType: 'MANAGER', outcome: 'NO_RESPONSE' }]),
    ).toEqual([]);
  });

  it('keeps each group inside its own quarter of the ring', () => {
    const [self] = ringArcs([AISHA_REPORT.groups[0]]);
    const reports = ringArcs([AISHA_REPORT.groups[3]]);

    expect(self).toEqual({
      group: 'SELF',
      shown: true,
      dash: '80.00 280.00',
      offset: 40,
    });
    // The fourth quarter starts at 270 - 40 and holds four segments.
    expect(reports.map((arc) => -arc.offset)).toEqual([
      231.5, 251.5, 271.5, 291.5,
    ]);
  });
});

describe('WhoRespondedComponent', () => {
  const lines = (report: typeof AISHA_REPORT) =>
    wordsOf(render(WhoRespondedComponent, { report }), '.rr-l');

  it('says who responded, group by group, in the fixed order', () => {
    expect(lines(AISHA_REPORT)).toEqual([
      'Self: 1 response',
      'Manager: 1 response, Farah Irwin',
      'Peers: Not shown',
      'Direct reports: 4 responses',
    ]);
  });

  it('says the same of a group in which nobody was asked', () => {
    expect(lines(GITA_REPORT).slice(2)).toEqual([
      'Peers: Not shown',
      'Direct reports: Not shown',
    ]);
  });

  it('lists only the groups the cycle uses', () => {
    expect(lines(TWO_GROUPS_REPORT)).toEqual([
      'Self: 1 response',
      'Manager: 1 response, Ben Thorne',
    ]);
  });

  it('hides the ring from assistive technology: the lines say everything it shows', () => {
    const part = render(WhoRespondedComponent, { report: AISHA_REPORT });

    expect(part.querySelector('.rr-ring')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    const counted = AISHA_REPORT.groups.reduce(
      (sum, group) =>
        group.outcome === 'SHOWN' ? sum + group.responseCount : sum,
      0,
    );
    expect(part.querySelector('.hub b')?.textContent).toBe(String(counted));
  });

  it('draws no ring where no group is shown', () => {
    const part = render(WhoRespondedComponent, {
      report: NOTHING_TO_SHOW_REPORT,
    });

    expect(part.querySelector('.rr-ring')).toBeNull();
    expect(wordsOf(part, '.rr-l')).toHaveLength(4);
  });

  it('shows the released comments of each shown group under the template’s label, and none for a group that is not shown', () => {
    const part = render(WhoRespondedComponent, {
      report: AISHA_REPORT,
      block: {
        kind: 'WHO_RESPONDED',
        title: 'Your raters',
        beside: false,
        commentCounts: [
          { raterGroupType: 'SELF', count: 1 },
          { raterGroupType: 'MANAGER', count: 1 },
          { raterGroupType: 'DIRECT_REPORT', count: 3 },
        ],
        commentLabel: 'Remarks',
      },
    });
    const said = wordsOf(part, '.rr-l');

    expect(said[3]).toContain('Remarks 3');
    expect(said[2]).not.toContain('Remarks');
    expect(said[2]).not.toMatch(/\d/);
  });

  it('shows no comment count where the template asks for none', () => {
    const part = render(WhoRespondedComponent, { report: AISHA_REPORT });

    expect(part.querySelector('.remarks')).toBeNull();
  });
});
