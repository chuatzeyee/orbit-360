import type { RateeReportDetail } from '@orbit360/contract';
import { NOT_SHOWN } from '../../../report-view/stand-ins/anonymity-words';
import { NEUE_REPORTS } from '../../testing/neue-reports';
import { withBlock, withoutBlock } from '../../testing/neue-templates';
import { coverModel, lengthOf } from './cover.model';
import { COVER_WORDS } from './cover.words';

describe('the model of the cover', () => {
  it('says whose report it is, of which cycle, and by which template', () => {
    const report = NEUE_REPORTS.full;
    const model = coverModel(report);
    expect(model.name).toBe('Nell Ashby');
    expect(model.len).toBeNull();
    expect(model.jobTitle).toBe('Product Lead');
    expect(model.division).toBe('Delivery');
    expect(model.cycle).toBe(report.cycle.name);
    expect(model.template).toBe(report.template.name);
    expect(model.closedOn).not.toBe('');
    expect(model.closedOn).not.toContain('T');
  });

  it('draws one ring a group in the fixed order, a tick a response', () => {
    const { rings } = coverModel(NEUE_REPORTS.full);
    expect(rings.map((ring) => ring.group)).toEqual([
      'SELF',
      'MANAGER',
      'PEER',
      'DIRECT_REPORT',
    ]);
    expect(rings.map((ring) => ring.label)).toEqual([
      'Self',
      'Manager',
      'Peers',
      'Direct reports',
    ]);
    expect(rings.map((ring) => ring.state)).toEqual([
      'shown',
      'shown',
      'shown',
      'shown',
    ]);
    expect(rings.map((ring) => ring.ticks)).toEqual([1, 1, 4, 3]);
    rings.forEach((ring) => expect(ring.angles).toHaveLength(ring.ticks ?? 0));
  });

  it('spreads the ticks of a ring evenly round it', () => {
    const peers = coverModel(NEUE_REPORTS.full).rings[2];
    const steps = peers.angles
      .slice(1)
      .map((angle, at) => angle - peers.angles[at]);
    steps.forEach((step) => expect(step).toBeCloseTo(90, 5));
  });

  it('says the responses of the shown groups as the summary counts them, and sums none itself', () => {
    expect(coverModel(NEUE_REPORTS.full).answered).toBe('9');
    const other = withBlock(NEUE_REPORTS.full, 'SUMMARY', (block) => ({
      ...block,
      responses: 7,
    }));
    expect(coverModel(other).answered).toBe('7');
    expect(
      coverModel(withoutBlock(NEUE_REPORTS.full, 'SUMMARY')).answered,
    ).toBeNull();
  });

  it('names a group as the template of the report names it', () => {
    const report = NEUE_REPORTS.full;
    const relabelled: RateeReportDetail = {
      ...report,
      template: {
        ...report.template,
        labels: {
          groups: [{ raterGroupType: 'PEER', label: 'Colleagues' }],
          others: 'Others',
          comments: 'Comments',
        },
      },
    };
    const model = coverModel(relabelled);
    expect(model.rings[2].label).toBe('Colleagues');
    expect(model.summary).toContain('Colleagues 4');
  });

  it('gives a group that is not shown a ring with no tick and no count', () => {
    const model = coverModel(NEUE_REPORTS.peersWithheld);
    const peers = model.rings[2];
    expect(peers).toMatchObject({
      group: 'PEER',
      state: 'withheld',
      ticks: null,
      angles: [],
    });
    // The count leaves the group out: it says nothing of how many peers responded.
    expect(model.answered).toBe('5');
    expect(model.summary).toContain(`Peers ${NOT_SHOWN}`);
    expect(JSON.stringify(peers)).not.toMatch(/\d/);
  });

  it('draws the same ring for a group that is not shown whatever lies behind it', () => {
    const report = NEUE_REPORTS.peersWithheld;
    const other: RateeReportDetail = {
      ...report,
      groups: report.groups.map((group) =>
        group.raterGroupType === 'PEER' ? { ...group, minimum: 5 } : group,
      ),
    };
    expect(coverModel(other).rings[2]).toEqual(coverModel(report).rings[2]);
  });

  it('gives an identified group without a response a faint ring with no tick', () => {
    const model = coverModel(NEUE_REPORTS.nothingToShow);
    expect(model.rings.map((ring) => ring.state)).toEqual([
      'none',
      'none',
      'withheld',
      'withheld',
    ]);
    expect(model.rings.every((ring) => ring.ticks === null)).toBe(true);
    expect(model.answered).toBeNull();
    expect(model.summary).toContain(`Self ${COVER_WORDS.none}`);
  });

  it('sets a name at the size that keeps it to a few lines beside the figure', () => {
    // Short words, no more than two: the cover's own size.
    expect(lengthOf('Tomasz Vale')).toBeNull();
    expect(lengthOf('Ada Li')).toBeNull();
    // A word too long for a line at that size, or a third word: one size down.
    expect(lengthOf('Mei Tanaka-Wells')).toBe('long');
    expect(lengthOf('Nell Ashby Reed')).toBe('long');
    expect(lengthOf('Bartholomew Finch')).toBe('long');
    // A word too long for a line one size down, or a long name: two sizes down.
    expect(lengthOf('Anneliese Featherstonehaugh')).toBe('longer');
    expect(lengthOf('Maria Teresa Fernandez Castillo')).toBe('longer');
  });

  it('marks a long name, which is set down in size and never cut', () => {
    const model = coverModel(NEUE_REPORTS.longName);
    expect(model.len).toBe('longer');
    expect(model.name).toBe(NEUE_REPORTS.longName.ratee.displayName);
    expect(model.division).toBeNull();
  });

  it('holds no figure of the report but the counts of the shown groups', () => {
    const said = JSON.stringify(coverModel(NEUE_REPORTS.full));
    expect(said).not.toMatch(/"\d\.\d/);
  });
});
