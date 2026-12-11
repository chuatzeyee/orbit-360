import { reportSummary } from '../../reports/report-view/summary/report-summary';
import { EXAMPLE_FACTS } from './example.data';
import { exampleReelReport } from './example-reel';

describe('what the front door says of the example report', () => {
  const summary = reportSummary(exampleReelReport());

  it('is the overall figure, the self-rating and the difference the report engine gives', () => {
    const overall = summary.overall;
    expect(overall?.title).toBe(EXAMPLE_FACTS.overall.title);
    expect(overall?.others).toEqual({
      kind: 'SHOWN',
      text: EXAMPLE_FACTS.overall.figure,
    });
    expect(overall?.outOf).toBe(EXAMPLE_FACTS.overall.outOf);
    expect(overall?.self).toEqual({
      label: EXAMPLE_FACTS.overall.self.label,
      figure: { kind: 'SHOWN', text: EXAMPLE_FACTS.overall.self.figure },
    });
    expect(overall?.difference).toBe(EXAMPLE_FACTS.overall.difference);
  });

  it('is the sections of the report, figure for figure', () => {
    expect(
      summary.sections?.rows.map(({ name, figure, share }) => ({
        name,
        figure: figure.kind === 'SHOWN' ? figure.text : null,
        share,
      })),
    ).toEqual(EXAMPLE_FACTS.sections);
  });

  it('is the groups of the report, with peers not shown', () => {
    expect(
      summary.groups.map(({ type, label, state, detail }) => ({
        type,
        label,
        shown: state !== 'NOT_SHOWN',
        // The report names the example's manager; the front door keeps the count alone.
        detail: detail.split(',')[0],
      })),
    ).toEqual(EXAMPLE_FACTS.groups);
  });

  it('names the strength and the area the report names', () => {
    expect(summary.strengths.map(({ name }) => name)).toEqual([
      EXAMPLE_FACTS.strength,
    ]);
    expect(summary.areas.map(({ name }) => name)).toEqual([EXAMPLE_FACTS.area]);
  });
});
