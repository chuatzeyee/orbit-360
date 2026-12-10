import type { FigureRowView, QuestionId } from '@orbit360/contract';
import { blockOf } from '../../report-view/layout-find';
import { NEUE_REPORTS } from '../testing/neue-reports';
import { withBlock, withoutBlock } from '../testing/neue-templates';
import {
  commentQuestionsIn,
  othersIn,
  questionRowsIn,
  sectionsIn,
} from './chosen';

const report = NEUE_REPORTS.full;
const block = blockOf(report.layout, 'QUESTION_BY_QUESTION');
if (!block) {
  throw new Error('the fixture has a block of questions');
}

describe('what the template of a report chose to show', () => {
  it('gives a section each category of the questions the block lists, in its order', () => {
    const sections = sectionsIn(report);
    expect(sections.map((section) => section.name)).toEqual([
      'Communication',
      'Working with others',
      'Getting things done',
      'Growth',
      'Overall',
    ]);
    expect(sections[0].questions.map((question) => question.title)).toEqual([
      'Explains things clearly',
      'Listens before responding',
      'Keeps people informed',
      'Writes usefully',
    ]);
    expect(sections.every((section) => section.row === null)).toBe(true);
  });

  it('leaves out a question the block does not list, and a section with none left', () => {
    const kept = block.questionIds.slice(1, 3);
    const some = withBlock(report, 'QUESTION_BY_QUESTION', (entry) => ({
      ...entry,
      questionIds: kept,
    }));
    const sections = sectionsIn(some);
    expect(sections.map((section) => section.name)).toEqual(['Communication']);
    expect(sections[0].questions.map((question) => question.id)).toEqual(kept);
  });

  it('has no section where the template leaves the block of questions out', () => {
    expect(sectionsIn(withoutBlock(report, 'QUESTION_BY_QUESTION'))).toEqual(
      [],
    );
    expect(
      questionRowsIn(withoutBlock(report, 'QUESTION_BY_QUESTION')).size,
    ).toBe(0);
  });

  it('heads the sections by the rows of a block that groups its questions, a map standing for its competencies', () => {
    const [first, second, third] = block.rows;
    const head = (
      key: string,
      name: string,
      children: readonly FigureRowView[],
    ): FigureRowView => ({
      ...first,
      itemKind: 'COMPETENCY',
      key,
      name,
      children,
    });
    const groupedReport = withBlock(
      report,
      'QUESTION_BY_QUESTION',
      (entry) => ({
        ...entry,
        grouped: true,
        rows: [
          {
            ...head('m', 'A map', [
              head('c-1', 'Clarity', [first, second]),
              head('c-2', 'Follow-through', [third]),
            ]),
            itemKind: 'MAP',
          },
        ],
      }),
    );
    const sections = sectionsIn(groupedReport);
    expect(sections.map((section) => [section.subject, section.name])).toEqual([
      ['c-1', 'Clarity'],
      ['c-2', 'Follow-through'],
    ]);
    expect(sections[0].questions.map((question) => question.id)).toEqual([
      first.key,
      second.key,
    ]);
    expect(sections[0].row?.key).toBe('c-1');
    expect([...questionRowsIn(groupedReport).keys()]).toEqual([
      first.key,
      second.key,
      third.key,
    ]);
  });

  it('gives a page to the comment questions the block of comments lists, and to none without the block', () => {
    const asked = report.questions.filter((entry) => entry.type === 'TEXT');
    expect(commentQuestionsIn(report).map((entry) => entry.id)).toEqual(
      asked.map((entry) => entry.id),
    );
    const one = withBlock(report, 'COMMENTS', (entry) => ({
      ...entry,
      questionIds: [asked[2].id as QuestionId],
    }));
    expect(commentQuestionsIn(one).map((entry) => entry.id)).toEqual([
      asked[2].id,
    ]);
    expect(commentQuestionsIn(withoutBlock(report, 'COMMENTS'))).toEqual([]);
  });

  it('prints the others figure of a row only where its block shows it', () => {
    const row = block.rows[0];
    const text = row.others.outcome === 'RELEASED' ? row.others.text : null;
    expect(text).not.toBeNull();
    expect(othersIn(block, row)).toBe(text);
    expect(othersIn(undefined, row)).toBeNull();
    expect(othersIn(block, undefined)).toBeNull();
    const banded: FigureRowView = {
      ...row,
      others: {
        outcome: 'RELEASED',
        text: text ?? '',
        band: {
          bandSetKey: 'b',
          position: 1,
          label: 'Low',
          meaning: 'NEITHER',
        },
      },
    };
    // A block that shows the band alone prints no figure; without a band the figure stands.
    const bandOnly = { ...block, showOthersFigure: false, showBand: true };
    expect(othersIn(bandOnly, banded)).toBeNull();
    expect(othersIn(bandOnly, row)).toBe(text);
  });
});
