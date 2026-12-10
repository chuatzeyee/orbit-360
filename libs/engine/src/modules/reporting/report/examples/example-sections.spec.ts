import { STANDARD_BOUND_TEMPLATE } from '../bound-template';
import { exampleReport } from './example-report';

/**
 * The samples a design is judged on: a questionnaire of several sections
 * with a few questions each, one group under its minimum and comments, so
 * that a table has rows and a page has something to overflow with.
 */
describe('the sample of several sections', () => {
  const five = exampleReport('FIVE_SECTIONS', STANDARD_BOUND_TEMPLATE);
  const eight = exampleReport('EIGHT_SECTIONS', STANDARD_BOUND_TEMPLATE);

  it('has five sections of three rating questions, and the long one eight', () => {
    expect(five.combined?.categories).toHaveLength(5);
    expect(eight.combined?.categories).toHaveLength(8);
    for (const { questionCount } of five.combined?.categories ?? []) {
      expect(questionCount).toBe(3);
    }
  });

  it('has the peers under their minimum and the direct reports shown', () => {
    const outcome = (type: string) =>
      five.groups.find(({ raterGroupType }) => raterGroupType === type)
        ?.outcome;
    expect(outcome('PEER')).toBe('WITHHELD');
    expect(outcome('DIRECT_REPORT')).toBe('SHOWN');
    expect(JSON.stringify(five)).not.toContain('never shown');
  });

  it('has released comments, and sections whose figures differ', () => {
    const comments = five.questions.flatMap((question) =>
      question.type === 'TEXT'
        ? question.cells.flatMap((cell) =>
            cell.outcome === 'RELEASED' ? cell.comments : [],
          )
        : [],
    );
    expect(comments.length).toBeGreaterThanOrEqual(4);
    const averages = new Set(
      five.combined?.categories.map(({ others }) => others?.average),
    );
    expect(averages.size).toBeGreaterThanOrEqual(3);
  });
});
