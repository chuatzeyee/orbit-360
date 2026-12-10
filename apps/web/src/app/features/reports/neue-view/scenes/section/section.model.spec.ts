import type { RateeReportDetail } from '@orbit360/contract';
import {
  NOT_SHOWN,
  noResponse,
  notShownReason,
} from '../../../report-view/stand-ins/anonymity-words';
import { NEUE_REPORTS } from '../../testing/neue-reports';
import { withBlock, withoutBlock } from '../../testing/neue-templates';
import { type ChoiceRow, type RatingRow, sectionModel } from './section.model';
import { SECTION_WORDS } from './section.words';

const ratings = (report: RateeReportDetail, category: string) =>
  sectionModel(report, category).rows.filter(
    (row): row is RatingRow => row.kind === 'rating',
  );

describe('the model of a section page', () => {
  it('lists the rating questions of the section in the order asked, and leaves its comment question out', () => {
    const model = sectionModel(NEUE_REPORTS.full, 'Communication');
    expect(model.name).toBe('Communication');
    expect(model.rows.map((row) => row.title)).toEqual([
      'Explains things clearly',
      'Listens before responding',
      'Keeps people informed',
      'Writes usefully',
    ]);
    expect(model.count).toBe('4 questions');
    expect(model.dense).toBe(false);
    expect(model.reasons).toEqual([]);
  });

  it('prints the section figure and each question figure as the server wrote them', () => {
    const report = NEUE_REPORTS.full;
    const model = sectionModel(report, 'Communication');
    expect(model.figure).toBe(
      report.combined?.categories.find(
        (entry) => entry.category === 'Communication',
      )?.others?.basis.shown,
    );
    expect(model.scaleWords).toBe('out of 5');
    for (const row of ratings(report, 'Communication')) {
      const question = report.questions.find((entry) => entry.id === row.id);
      if (question?.type !== 'RATING') {
        throw new Error('a rating row is of a rating question');
      }
      expect(row.others).toBe(question.others?.basis.shown);
      expect(row.scaleWords).toBeNull();
    }
  });

  it('gives a line a rater group in the fixed order, with the text of the layout row', () => {
    const report = NEUE_REPORTS.full;
    const [row] = ratings(report, 'Communication');
    expect(row.lines.map((line) => line.label)).toEqual([
      'Self',
      'Manager',
      'Peers',
      'Direct reports',
    ]);
    const sent = report.layout.blocks.find(
      (block) => block.kind === 'QUESTION_BY_QUESTION',
    );
    const layoutRow =
      sent?.kind === 'QUESTION_BY_QUESTION'
        ? sent.rows.find((entry) => entry.key === row.id)
        : undefined;
    row.lines.forEach((line, at) => {
      const figure = layoutRow?.groups[at];
      expect(line.state).toBe('released');
      expect(line.text).toBe(
        figure?.outcome === 'RELEASED' ? figure.text : null,
      );
      expect(line.words).toBeNull();
    });
    expect(row.selfAt).toBe(row.lines[0].at);
  });

  it('keeps the line of a group that is not shown, with the words and nothing else', () => {
    const report = NEUE_REPORTS.peersWithheld;
    const model = sectionModel(report, 'Communication');
    for (const row of ratings(report, 'Communication')) {
      const peers = row.lines.find((line) => line.group === 'PEER');
      expect(peers).toEqual({
        group: 'PEER',
        label: 'Peers',
        state: 'withheld',
        text: null,
        words: NOT_SHOWN,
        at: null,
      });
    }
    expect(model.reasons).toEqual([
      notShownReason('PEER', 'TOO_FEW_RESPONSES', 3),
    ]);
    expect(model.reasons.join(' ')).not.toMatch(/\d/);
  });

  it('never yields a figure, a mark or a count for a group that is not shown, in any section', () => {
    const report = NEUE_REPORTS.peersWithheld;
    const categories = new Set(report.questions.map((entry) => entry.category));
    for (const category of categories) {
      for (const row of sectionModel(report, category).rows) {
        if (row.kind === 'rating') {
          const peers = row.lines.find((line) => line.group === 'PEER');
          expect(peers?.text).toBeNull();
          expect(peers?.at).toBeNull();
        } else {
          expect(
            row.options.flatMap((option) =>
              option.tallies.filter((tally) => tally.group === 'PEER'),
            ),
          ).toEqual([]);
        }
      }
    }
  });

  it('says No rating on the own line, once why, and draws others alone, where the person gave no answer', () => {
    const report = NEUE_REPORTS.noSelf;
    const model = sectionModel(report, 'Communication');
    for (const row of ratings(report, 'Communication')) {
      expect(row.lines[0]).toMatchObject({
        group: 'SELF',
        state: 'no-answer',
        text: null,
        words: SECTION_WORDS.noRating,
        at: null,
      });
      expect(row.selfAt).toBeNull();
      expect(row.others).not.toBeNull();
    }
    expect(model.hasSelf).toBe(false);
    expect(model.hasOthers).toBe(true);
    expect(model.reasons).toEqual([noResponse('SELF')]);
  });

  it('states the scale of a question that is not on the main one, and has no section figure for it', () => {
    const model = sectionModel(NEUE_REPORTS.full, 'Overall');
    expect(model.figure).toBeNull();
    expect(model.scaleWords).toBeNull();
    expect(
      model.rows.map((row) => (row.kind === 'rating' ? row.scaleWords : '')),
    ).toEqual(['on a scale of 0 to 10', 'on a scale of 0 to 10']);
    expect(model.hasOthers).toBe(true);
  });

  it('is dense with more than five questions, and keeps a long title and text whole', () => {
    const report = NEUE_REPORTS.longTexts;
    const model = sectionModel(report, 'Communication');
    expect(model.rows).toHaveLength(7);
    expect(model.dense).toBe(true);
    expect(model.rows[0].title.length).toBeGreaterThan(200);
    expect(model.rows[0].title).toBe(report.questions[0].title);
    expect(model.rows[0].text).toBe(report.questions[0].text);
  });

  it('counts the times each option of a choice question was chosen, a tally a group that is shown', () => {
    const report = NEUE_REPORTS.manyAnswers;
    const row = sectionModel(report, 'Communication').rows[0] as ChoiceRow;
    expect(row.kind).toBe('choice');
    expect(row.options.map((option) => option.label)).toEqual([
      'In meetings',
      'In writing',
      'One to one',
    ]);
    expect(
      row.options[0].tallies.map((tally) => [tally.label, tally.count]),
    ).toEqual([
      ['Self', 1],
      ['Manager', 0],
      ['Peers', 2],
      ['Direct reports', 1],
    ]);
    expect(row.absent).toEqual([]);
  });

  it('has no row for a section the report does not hold', () => {
    const model = sectionModel(NEUE_REPORTS.full, 'Nowhere');
    expect(model.rows).toEqual([]);
    expect(model.figure).toBeNull();
    expect(sectionModel(NEUE_REPORTS.full, null).rows).toEqual([]);
  });

  it('has no page content where the template leaves the block of questions out', () => {
    const bare = withoutBlock(NEUE_REPORTS.full, 'QUESTION_BY_QUESTION');
    expect(sectionModel(bare, 'Communication').rows).toEqual([]);
  });

  it('lists only the questions the block of questions lists', () => {
    const report = NEUE_REPORTS.full;
    const first = ratings(report, 'Communication')[0];
    const without = withBlock(report, 'QUESTION_BY_QUESTION', (block) => ({
      ...block,
      questionIds: block.questionIds.filter((id) => id !== first.id),
      rows: block.rows.filter((row) => row.key !== first.id),
    }));
    expect(
      ratings(without, 'Communication').map((row) => row.id),
    ).not.toContain(first.id);
    expect(ratings(without, 'Communication')).toHaveLength(3);
  });

  it('draws no line of a group where the template shows no group figures', () => {
    const report = withBlock(
      NEUE_REPORTS.full,
      'QUESTION_BY_QUESTION',
      (block) => ({ ...block, showGroupFigures: false }),
    );
    const model = sectionModel(report, 'Communication');
    for (const row of ratings(report, 'Communication')) {
      expect(row.lines).toEqual([]);
      expect(row.selfAt).toBeNull();
      expect(row.others).not.toBeNull();
    }
    expect(model.hasSelf).toBe(false);
  });

  it('draws neither a figure nor a mark for a group the row of the layout does not print', () => {
    const report = withBlock(
      NEUE_REPORTS.full,
      'QUESTION_BY_QUESTION',
      (block) => ({
        ...block,
        rows: block.rows.map((row) => ({
          ...row,
          groups: row.groups.filter((group) => group.raterGroupType !== 'PEER'),
        })),
      }),
    );
    for (const row of ratings(report, 'Communication')) {
      expect(row.lines.map((line) => line.group)).toEqual([
        'SELF',
        'MANAGER',
        'DIRECT_REPORT',
      ]);
      for (const line of row.lines) {
        expect(line.text).not.toBeNull();
        expect(line.at).not.toBeNull();
      }
    }
  });

  it('prints no others figure and no others mark where the template shows the band alone', () => {
    const report = withBlock(
      NEUE_REPORTS.full,
      'QUESTION_BY_QUESTION',
      (block) => ({
        ...block,
        showOthersFigure: false,
        showBand: true,
        rows: block.rows.map((row) => ({
          ...row,
          others:
            row.others.outcome === 'RELEASED'
              ? {
                  ...row.others,
                  band: {
                    bandSetKey: 'b',
                    position: 1,
                    label: 'Steady',
                    meaning: 'NEITHER' as const,
                  },
                }
              : row.others,
        })),
      }),
    );
    const model = sectionModel(report, 'Communication');
    for (const row of ratings(report, 'Communication')) {
      expect(row.others).toBeNull();
      expect(row.othersAt).toBeNull();
    }
    expect(model.hasOthers).toBe(false);
  });

  it('heads a page by the row of a template that groups its questions, with that row figure', () => {
    const base = NEUE_REPORTS.full;
    const report = withBlock(base, 'QUESTION_BY_QUESTION', (block) => ({
      ...block,
      grouped: true,
      rows: [
        {
          ...block.rows[0],
          itemKind: 'COMPETENCY' as const,
          key: 'c-1',
          name: 'Clarity',
          others: { outcome: 'RELEASED' as const, text: '4.2', band: null },
          children: block.rows.slice(0, 2),
        },
      ],
    }));
    const model = sectionModel(report, 'c-1');
    expect(model.name).toBe('Clarity');
    expect(model.figure).toBe('4.2');
    expect(model.rows.map((row) => row.id)).toEqual(
      ratings(base, 'Communication')
        .slice(0, 2)
        .map((row) => row.id),
    );
    expect((model.rows[0] as RatingRow).others).toBe(
      ratings(base, 'Communication')[0].others,
    );
  });
});
