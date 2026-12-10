import type { RateeReportDetail } from '@orbit360/contract';
import { NOT_SHOWN } from '../../../report-view/stand-ins/anonymity-words';
import { deckOf } from '../../deck/deck-of';
import { NEUE_REPORTS } from '../../testing/neue-reports';
import {
  withAdded,
  withBlock,
  withoutBlock,
} from '../../testing/neue-templates';
import { overallModel } from './overall.model';
import { OVERALL_WORDS } from './overall.words';

const modelOf = (report: RateeReportDetail) =>
  overallModel(report, deckOf(report));

describe('the model of the overall picture', () => {
  it('prints the others figure of the whole report as the server wrote it', () => {
    const report = NEUE_REPORTS.full;
    const model = modelOf(report);
    expect(model.others).toBe(report.combined?.overall.others?.basis.shown);
    expect(model.scaleWords).toBe('out of 5');
    expect(model.steps).toBe(5);
    expect(model.othersAt).toBeGreaterThan(0);
    expect(model.othersAt).toBeLessThanOrEqual(1);
  });

  it('sets the own figure beside it, as text', () => {
    const model = modelOf(NEUE_REPORTS.full);
    expect(model.self).toMatch(/^\d\.\d$/);
    expect(model.selfAt).not.toBeNull();
    expect(model.asksSelf).toBe(true);
  });

  it('has no own figure and no own mark where the person gave no answer about themselves', () => {
    const model = modelOf(NEUE_REPORTS.noSelf);
    expect(model.self).toBeNull();
    expect(model.selfAt).toBeNull();
    expect(model.asksSelf).toBe(true);
    expect(model.others).not.toBeNull();
  });

  it('carries the sentences of the summary, word for word', () => {
    const report = NEUE_REPORTS.full;
    const summary = report.layout.blocks.find(
      (block) => block.kind === 'SUMMARY',
    );
    expect(modelOf(report).sentences).toEqual(
      summary?.kind === 'SUMMARY' ? summary.sentences : [],
    );
  });

  it('lists a row a section that has a rating question, each opening its page', () => {
    const report = NEUE_REPORTS.full;
    const model = modelOf(report);
    expect(model.sections.map((row) => row.name)).toEqual([
      'Communication',
      'Working with others',
      'Getting things done',
      'Growth',
      'Overall',
    ]);
    expect(model.sections.map((row) => row.key)).toEqual([
      'section-1',
      'section-2',
      'section-3',
      'section-4',
      'section-5',
    ]);
    expect(model.sections[0].carry).toBe('sec-section-1');
    for (const row of model.sections.slice(0, 4)) {
      const sent = report.combined?.categories.find(
        (entry) => entry.category === row.name,
      );
      expect(row.text).toBe(sent?.others?.basis.shown);
      expect(row.words).toBeNull();
    }
  });

  it('says a section rated on another scale has no figure on this one', () => {
    const last = modelOf(NEUE_REPORTS.full).sections[4];
    expect(last.text).toBeNull();
    expect(last.at).toBeNull();
    expect(last.words).toBe(OVERALL_WORDS.otherScale);
  });

  it('reads the same figures whichever groups are shown: a group not shown is in none of them', () => {
    const report = NEUE_REPORTS.peersWithheld;
    const model = modelOf(report);
    expect(model.others).toBe(report.combined?.overall.others?.basis.shown);
    expect(report.combined?.overall.others?.groupsNotIncluded).toContain(
      'PEER',
    );
  });

  it('says Not shown where the report has no others figure', () => {
    const report = NEUE_REPORTS.full;
    const combined = report.combined;
    if (!combined) {
      throw new Error('the fixture is rated');
    }
    const hidden = withBlock(
      withBlock(report, 'BY_COMPETENCY', (block) => ({
        ...block,
        rows: block.rows.map((row) => ({
          ...row,
          others: { outcome: 'WITHHELD' },
        })),
      })),
      'SUMMARY',
      (block) => ({
        ...block,
        others: { outcome: 'WITHHELD' },
        othersOnScale: null,
      }),
    );
    const bare: RateeReportDetail = {
      ...hidden,
      combined: {
        ...combined,
        overall: { ...combined.overall, others: null },
        categories: combined.categories.map((entry) => ({
          ...entry,
          others: null,
        })),
      },
    };
    const model = modelOf(bare);
    expect(model.others).toBeNull();
    expect(model.othersAt).toBeNull();
    expect(model.notShown).toBe(NOT_SHOWN);
    expect(model.sections[0].words).toBe(NOT_SHOWN);
    expect(model.sections[0].text).toBeNull();
  });

  it('stands the mark of the others figure where the summary says it stands', () => {
    const report = withBlock(NEUE_REPORTS.full, 'SUMMARY', (block) => ({
      ...block,
      othersOnScale: 0.25,
    }));
    expect(modelOf(report).othersAt).toBe(0.25);
  });

  it('prints no figure the layout does not hold, whatever the combined figures say', () => {
    const report = NEUE_REPORTS.full;
    const bare: RateeReportDetail = {
      ...report,
      layout: { ...report.layout, blocks: [] },
    };
    const model = modelOf(bare);
    expect(report.combined?.overall.others).not.toBeNull();
    expect(model.others).toBeNull();
    expect(model.othersAt).toBeNull();
    expect(model.self).toBeNull();
    expect(model.sentences).toEqual([]);
    expect(model.sections).toEqual([]);
  });

  it('reads the overall figure from the block of the overall figure where the template has no summary', () => {
    const report = NEUE_REPORTS.full;
    const total = report.layout.blocks.find(
      (block) => block.kind === 'BY_RATER_GROUP',
    );
    if (total?.kind !== 'BY_RATER_GROUP') {
      throw new Error('the fixture has figures by rater group');
    }
    const own = withAdded(withoutBlock(report, 'SUMMARY', 'BY_RATER_GROUP'), {
      kind: 'OVERALL',
      title: null,
      beside: false,
      selfBeside: true,
      row: total.total,
    });
    const model = modelOf(own);
    expect(model.others).toBe(modelOf(report).others);
    expect(model.self).toBe(modelOf(report).self);
    expect(model.othersAt).toBeCloseTo(modelOf(report).othersAt ?? -1, 1);
  });

  it('serves a questionnaire of one section and one of eight', () => {
    expect(modelOf(NEUE_REPORTS.oneSection).sections).toHaveLength(1);
    expect(modelOf(NEUE_REPORTS.eightSections).sections).toHaveLength(8);
  });
});
