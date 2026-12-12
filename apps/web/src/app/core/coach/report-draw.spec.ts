import type { CoachReply } from '@orbit360/contract';
import { AISHA_WITH_THREE_COMMENTS as AISHA_REPORT } from '../../features/reports/report-view/testing/report-fixtures';
import { AISHA_REPORT as FEW_COMMENTS } from '../../features/reports/report-view/testing/report-fixtures';
import { drawReply, figureOf, holdsQuote } from './report-draw';

const [RATING, TEXT] = AISHA_REPORT.questions;

const reply = (over: Partial<CoachReply>): CoachReply => ({
  text: '',
  figures: [],
  quotes: [],
  ask: null,
  fixed: null,
  ...over,
});

describe('what of a reply the page shows', () => {
  it('draws a figure from the report, whatever number the reply carried', () => {
    const drawn = drawReply(
      AISHA_REPORT,
      reply({
        figures: [
          { questionId: RATING.id, group: 'DIRECT_REPORT', question: 'Invented', mean: 1, count: 99, own: 1 },
        ],
      }),
    );
    expect(drawn.figures).toEqual([
      {
        questionId: RATING.id,
        group: 'DIRECT_REPORT',
        question: 'Communicates clearly',
        mean: (4).toFixed(AISHA_REPORT.template.display.decimalPlaces),
        count: 4,
        own: (4).toFixed(AISHA_REPORT.template.display.decimalPlaces),
      },
    ]);
  });

  it('draws no figure of a group the report withholds, or of a question it has not', () => {
    expect(figureOf(AISHA_REPORT, RATING.id, 'PEER')).toBeNull();
    expect(figureOf(AISHA_REPORT, 'no-such-question', 'MANAGER')).toBeNull();
    expect(figureOf(AISHA_REPORT, TEXT.id, 'MANAGER')).toBeNull();
    const drawn = drawReply(
      AISHA_REPORT,
      reply({ figures: [{ questionId: RATING.id, group: 'PEER', question: 'x', mean: 2, count: 2, own: null }] }),
    );
    expect(drawn.figures).toEqual([]);
  });

  it('shows a comment only where the report holds those very words under that question and group', () => {
    const held = { questionId: TEXT.id, group: 'DIRECT_REPORT' as const, text: 'Tell us sooner when priorities change.' };
    expect(holdsQuote(AISHA_REPORT, held)).toBe(true);
    expect(holdsQuote(AISHA_REPORT, { ...held, text: 'Tell us sooner when priorities change' })).toBe(false);
    expect(holdsQuote(AISHA_REPORT, { ...held, group: 'MANAGER' })).toBe(false);
    expect(holdsQuote(AISHA_REPORT, { ...held, questionId: RATING.id })).toBe(false);
    // Two of four commented in this one: the comments are withheld, so there is nothing to show.
    expect(holdsQuote(FEW_COMMENTS, held)).toBe(false);
    const drawn = drawReply(
      AISHA_REPORT,
      reply({ quotes: [held, { ...held, text: 'Somebody on your team thinks you are careless.' }] }),
    );
    expect(drawn.quotes).toEqual([{ ...held, question: 'What to do more of' }]);
  });
});
