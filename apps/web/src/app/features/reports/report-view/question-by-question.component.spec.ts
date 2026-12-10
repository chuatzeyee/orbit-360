import type { RateeReportDetail } from '@orbit360/contract';
import { QuestionByQuestionComponent } from './question-by-question.component';
import { reportOf } from './testing/report-builder';
import {
  AISHA_REPORT,
  BEN_REPORT,
  TWO_SCALES_REPORT,
} from './testing/report-fixtures';
import { laidOut, render, words, wordsOf } from './testing/render';

const part = (report: RateeReportDetail) =>
  render(QuestionByQuestionComponent, {
    block: laidOut(report, 'QUESTION_BY_QUESTION'),
    report,
  });

const rowsOf = (question: Element) =>
  Array.from(question.querySelectorAll('tbody tr'), (row) =>
    wordsOf(row, 'th, td'),
  );

describe('QuestionByQuestionComponent', () => {
  it('lists every question of the version, in its order and with its wording', () => {
    const element = part(TWO_SCALES_REPORT);

    expect(wordsOf(element, 'h3')).toHaveLength(15);
    expect(wordsOf(element, 'h3').slice(0, 2)).toEqual([
      'Makes sound technical decisions',
      'Weighs risk before committing',
    ]);
    expect(words(element.querySelector('.asked'))).toBe(
      'This person makes sound technical decisions.',
    );
  });

  it('Aisha: a rating question gives each shown group’s average and number of answers, and the notice for peers', () => {
    const [rating] = Array.from(part(AISHA_REPORT).querySelectorAll('li'));

    expect(rowsOf(rating)).toEqual([
      ['Self', '4.0', '1'],
      ['Manager', '3.0', '1'],
      [
        'Peers',
        'Not shown Fewer than three peers responded, so nothing from this group is shown.',
      ],
      ['Direct reports', '4.0', '4'],
    ]);
    expect(words(rating.querySelector('.beneath'))).toBe(
      'The average from the manager and direct reports is 3.8 out of 5. Peers are not included. 1 is Never, 5 is Always.',
    );
  });

  it('Ben: a question that too few peers answered carries its own notice in place of a figure', () => {
    const [, develops] = Array.from(part(BEN_REPORT).querySelectorAll('li'));

    expect(rowsOf(develops)[2]).toEqual([
      'Peers',
      'Not shown Fewer than three peers answered this question.',
    ]);
  });

  it('states both ends of a scale of 1 to 10 with its average', () => {
    const twelfth = part(TWO_SCALES_REPORT).querySelectorAll('li')[11];

    expect(words(twelfth.querySelector('.beneath'))).toBe(
      'The average from the manager and peers is 8.3 out of 10. Direct reports are not included. 1 is Not at all likely, 10 is Certain.',
    );
  });

  it('a multiple-choice question gives, for each shown group, the number who chose each option and the number who answered', () => {
    const choice = part(TWO_SCALES_REPORT).querySelectorAll('li')[12];

    expect(rowsOf(choice)).toEqual([
      ['Self 1 answered'],
      ['Technical depth', '0'],
      ['Leading others', '1'],
      ['Planning', '0'],
      ['Manager 1 answered'],
      ['Technical depth', '0'],
      ['Leading others', '1'],
      ['Planning', '0'],
      ['Peers 6 answered'],
      ['Technical depth', '1'],
      ['Leading others', '3'],
      ['Planning', '2'],
      ['Direct reports'],
      [
        'Not shown Fewer than three direct reports responded, so nothing from this group is shown.',
      ],
    ]);
  });

  it('a choice question that too few of a shown group answered shows no count for any option', () => {
    const report = reportOf({
      ratee: AISHA_REPORT.ratee,
      recordedManager: null,
      groups: [AISHA_REPORT.groups[3]],
      questions: [
        {
          type: 'MCQ',
          title: 'Preferred way of working',
          text: 'How does this person prefer to work?',
          category: 'Communication',
          options: ['Alone', 'In a pair'],
          allowsMultiple: true,
          choices: { DIRECT_REPORT: [[0], [0, 1]] },
        },
      ],
    });

    const [choice] = Array.from(part(report).querySelectorAll('li'));

    expect(rowsOf(choice)).toEqual([
      ['Direct reports'],
      ['Not shown Fewer than three direct reports answered this question.'],
    ]);
    expect(words(choice.querySelector('.beneath'))).toBe(
      'Several options could be chosen, so counts can add up to more than the answers.',
    );
  });

  it('a text question points to its comments, and is never described as not shown for having no average', () => {
    const text = part(AISHA_REPORT).querySelectorAll('li')[1];

    expect(words(text)).toBe(
      'Q2 Communication What to do more of What should this person do more of? See Comments, below.',
    );
    expect(text.querySelector('app-not-shown, table')).toBeNull();
  });

  it('captions every table with its question', () => {
    expect(wordsOf(part(AISHA_REPORT), 'caption')).toEqual([
      'Communicates clearly: average and number of answers, by rater group',
    ]);
  });

  it('a question the template gives a short label is headed by it, the server’s name for its row', () => {
    const block = laidOut(AISHA_REPORT, 'QUESTION_BY_QUESTION');
    const element = render(QuestionByQuestionComponent, {
      block: {
        ...block,
        rows: block.rows.map((row, at) =>
          at === 0 ? { ...row, name: '01. Speaks plainly' } : row,
        ),
      },
      report: AISHA_REPORT,
    });

    expect(wordsOf(element, 'h3')[0]).toBe('01. Speaks plainly');
  });
});
