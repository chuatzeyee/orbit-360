import type { RateeReportDetail } from '@orbit360/contract';
import { deckOf } from '../../deck/deck-of';
import { NEUE_REPORTS } from '../../testing/neue-reports';
import { closingModel } from './closing.model';
import { CLOSING_WORDS } from './closing.words';

const SITE = 'Copyright 2026 Larkfield Works, an invented company';
const modelOf = (report: RateeReportDetail, line: string | null = SITE) =>
  closingModel(report, deckOf(report), line);

describe('the model of the closing page', () => {
  it('says whose report it was and of which cycle, and three things to do', () => {
    const report = NEUE_REPORTS.full;
    const model = modelOf(report);
    expect(model.name).toBe(report.ratee.displayName);
    expect(model.cycle).toBe(report.cycle.name);
    expect(model.steps).toEqual(CLOSING_WORDS.steps);
    expect(model.steps).toHaveLength(3);
  });

  it('draws a tick a page of the deck, whatever its length', () => {
    expect(modelOf(NEUE_REPORTS.full).ring).toHaveLength(15);
    expect(modelOf(NEUE_REPORTS.nothingToShow).ring).toHaveLength(3);
    expect(modelOf(NEUE_REPORTS.full).ringName).toBe(
      'The 15 pages of this report, in 5 chapters',
    );
  });

  it('carries the copyright line of the site', () => {
    expect(modelOf(NEUE_REPORTS.full).copyright).toBe(SITE);
    expect(modelOf(NEUE_REPORTS.full, `  ${SITE} `).copyright).toBe(SITE);
  });

  it('has no line where the site has none, or where the template already says the same on every page', () => {
    expect(modelOf(NEUE_REPORTS.full, null).copyright).toBeNull();
    expect(modelOf(NEUE_REPORTS.full, '   ').copyright).toBeNull();
    const report = NEUE_REPORTS.full;
    const own: RateeReportDetail = {
      ...report,
      template: { ...report.template, copyrightLine: SITE },
    };
    expect(modelOf(own).copyright).toBeNull();
  });

  it('holds no figure of the report', () => {
    const { ring, ringName, ...said } = modelOf(NEUE_REPORTS.full, null);
    expect(ring.length).toBeGreaterThan(0);
    expect(ringName).toMatch(/15/);
    expect(JSON.stringify(said)).not.toMatch(/\d/);
  });
});
