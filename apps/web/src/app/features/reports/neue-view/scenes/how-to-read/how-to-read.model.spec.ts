import type { RateeReportDetail } from '@orbit360/contract';
import { NOT_SHOWN } from '../../../report-view/stand-ins/anonymity-words';
import { WHO_CARRY } from '../../scene/scene.contract';
import { NEUE_REPORTS } from '../../testing/neue-reports';
import { withBlock, withoutBlock } from '../../testing/neue-templates';
import { howToReadModel } from './how-to-read.model';
import { HOW_WORDS } from './how-to-read.words';

describe('the model of how to read the report', () => {
  it('lists who answered, a row a group, with the count of a shown group as text', () => {
    const { groups } = howToReadModel(NEUE_REPORTS.full);
    expect(groups.map((row) => row.label)).toEqual([
      'Self',
      'Manager',
      'Peers',
      'Direct reports',
    ]);
    expect(groups.map((row) => row.count)).toEqual(['1', '1', '4', '3']);
    expect(groups.map((row) => row.ticks)).toEqual([1, 1, 4, 3]);
    expect(groups.map((row) => row.attributed)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(groups.map((row) => row.carry)).toEqual([
      WHO_CARRY.SELF,
      WHO_CARRY.MANAGER,
      WHO_CARRY.PEER,
      WHO_CARRY.DIRECT_REPORT,
    ]);
  });

  it('says Not shown for a group that is not shown, with its minimum in words and no count', () => {
    const peers = howToReadModel(NEUE_REPORTS.peersWithheld).groups[2];
    expect(peers.state).toBe('withheld');
    expect(peers.count).toBe(NOT_SHOWN);
    expect(peers.ticks).toBeNull();
    expect(peers.detail).toBe(HOW_WORDS.fewerThan('three'));
    expect(`${peers.count} ${peers.detail}`).not.toMatch(/\d/);
  });

  it('says that an identified group did not respond', () => {
    const { groups } = howToReadModel(NEUE_REPORTS.nothingToShow);
    expect(groups[0]).toMatchObject({
      state: 'none',
      count: HOW_WORDS.noResponse,
      ticks: null,
    });
    expect(groups[1]).toMatchObject({
      state: 'none',
      count: HOW_WORDS.noResponse,
      ticks: null,
    });
  });

  it('gives the account of anonymity the layout carries, sentence for sentence', () => {
    const report = NEUE_REPORTS.full;
    const account = report.layout.blocks.find(
      (block) => block.kind === 'ANONYMITY_ACCOUNT',
    );
    if (account?.kind !== 'ANONYMITY_ACCOUNT') {
      throw new Error('the fixture has an account of anonymity');
    }
    expect(account.lines.length).toBeGreaterThan(0);
    expect(howToReadModel(report).anonymity).toEqual(
      account.lines.map((line) => line.sentence),
    );
    const other = withBlock(report, 'ANONYMITY_ACCOUNT', (block) => ({
      ...block,
      lines: [{ sentence: 'Colleagues answer as a group.', identified: false }],
    }));
    expect(howToReadModel(other).anonymity).toEqual([
      'Colleagues answer as a group.',
    ]);
  });

  it('writes no account of its own where the layout has none', () => {
    expect(
      howToReadModel(withoutBlock(NEUE_REPORTS.full, 'ANONYMITY_ACCOUNT'))
        .anonymity,
    ).toEqual([]);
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
    expect(
      howToReadModel(relabelled).groups.map((group) => group.label),
    ).toEqual(['Self', 'Manager', 'Colleagues', 'Direct reports']);
  });

  it('reads the scale from the main scale of the report', () => {
    const { scale } = howToReadModel(NEUE_REPORTS.full);
    const main = NEUE_REPORTS.full.combined?.mainScale;
    expect(scale).toEqual({
      min: String(main?.min),
      max: String(main?.max),
      minLabel: main?.minLabel,
      maxLabel: main?.maxLabel,
      steps: 5,
    });
  });

  it('has no scale where no question is rated', () => {
    const unrated: RateeReportDetail = { ...NEUE_REPORTS.full, combined: null };
    expect(howToReadModel(unrated).scale).toBeNull();
  });

  it('carries the statement of a report about whom nothing can be shown', () => {
    expect(howToReadModel(NEUE_REPORTS.full).statement).toBeNull();
    expect(howToReadModel(NEUE_REPORTS.nothingToShow).statement).toBe(
      NEUE_REPORTS.nothingToShow.layout.nothingToShow,
    );
  });

  it('never yields a count, a tick or a figure for a group that is not shown', () => {
    for (const report of [
      NEUE_REPORTS.peersWithheld,
      NEUE_REPORTS.nothingToShow,
    ]) {
      for (const row of howToReadModel(report).groups) {
        if (row.state !== 'shown') {
          expect(row.ticks).toBeNull();
          expect(row.count).not.toMatch(/\d/);
        }
      }
    }
  });
});
