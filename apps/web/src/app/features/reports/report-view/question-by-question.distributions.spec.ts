import { QuestionByQuestionComponent } from './question-by-question.component';
import { AISHA_REPORT } from './testing/report-fixtures';
import { laidOut, render, words, wordsOf } from './testing/render';

const block = laidOut(AISHA_REPORT, 'QUESTION_BY_QUESTION');
const draw = (changes: Partial<typeof block>) =>
  render(QuestionByQuestionComponent, {
    block: { ...block, ...changes },
    report: AISHA_REPORT,
  });

describe('QuestionByQuestionComponent under a template', () => {
  it('shows no distribution where the template does not ask for one, as under the standard', () => {
    expect(
      draw({ showDistributions: false }).querySelector('.spread'),
    ).toBeNull();
  });

  it('shows each shown group’s count for every value of the scale where the template asks', () => {
    const root = draw({ showDistributions: true });
    const rating = AISHA_REPORT.questions.find((q) => q.type === 'RATING');
    if (rating?.type !== 'RATING')
      throw new Error('the fixture has no rating question');
    const tables = root.querySelectorAll('.spread');
    expect(tables.length).toBeGreaterThan(0);
    const first = tables[0];
    expect(words(first.querySelector('caption'))).toContain(
      'How many gave each rating',
    );
    const values = Array.from(
      { length: rating.scale.max - rating.scale.min + 1 },
      (_, i) => String(rating.scale.min + i),
    );
    expect(wordsOf(first, 'thead th[scope="col"]')).toEqual([
      'Rater group',
      ...values,
    ]);
    const released = rating.cells.filter((cell) => cell.outcome === 'RELEASED');
    expect(first.querySelectorAll('tbody tr').length).toBe(released.length);
    const counts =
      released[0].outcome === 'RELEASED' ? released[0].distribution : [];
    expect(wordsOf(first, 'tbody tr')[0]).toContain(
      counts.map((entry) => String(entry.count)).join(' '),
    );
  });

  it('says the server’s sentence where the filter keeps no question', () => {
    const root = draw({
      questionIds: [],
      note: 'No question of this survey is in this block.',
    });
    expect(words(root.querySelector('.note'))).toBe(
      'No question of this survey is in this block.',
    );
  });
});
