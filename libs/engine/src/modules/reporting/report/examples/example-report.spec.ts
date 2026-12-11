import { REPORT_EXAMPLES } from '@orbit360/contract';
import { STANDARD_BOUND_TEMPLATE } from '../bound-template';
import { DISPLAY_NAMES } from './example-cycles';
import { exampleReport, exampleSurveyOf } from './example-report';

// The examples are shown in the product itself, as what a report design is
// previewed on. Nothing shown there may read as a person or a place that
// somebody made up: people are shown by what they are to the reviewee.
describe('what an example report shows of its people', () => {
  const names = Object.values(DISPLAY_NAMES).flatMap((name) => [
    name,
    ...name.split(' '),
  ]);

  it.each(REPORT_EXAMPLES)('%s names nobody', (example) => {
    const shown = JSON.stringify([
      exampleReport(example, STANDARD_BOUND_TEMPLATE),
      exampleSurveyOf(example),
    ]);

    for (const name of names) {
      expect(shown).not.toContain(name);
    }
    expect(shown).not.toMatch(/Engineer/);
  });

  it('shows the reviewee and their manager by those words', () => {
    const report = exampleReport(REPORT_EXAMPLES[0], STANDARD_BOUND_TEMPLATE);

    expect(report.ratee.displayName).toBe('Example reviewee');
    expect(report.ratee.jobTitle).toBe('Example job title');
    expect(report.ratee.division).toBe('Example division');
    expect([null, 'Example manager']).toContain(
      report.recordedManager?.displayName ?? null,
    );
  });
});
