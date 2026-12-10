import type { DateOnly, LandingEntry } from '@orbit360/contract';
import {
  SUBMITTED,
  YEAR_END,
  aLandingPage,
  aReviewSession,
  anEntry,
  assignmentId,
} from '../testing/assignments.fixture';
import { landingSentence, stillToDo } from './landing-sentence';

const LATER = { ...YEAR_END, dueDate: '2026-12-11' as DateOnly };
const CLOSED = { ...YEAR_END, status: 'CLOSED' } as const;

function said(items: readonly LandingEntry[]): string {
  return landingSentence(aLandingPage(items)).replace(/\u00a0/g, ' ');
}

describe('landingSentence: the opening sentence of My surveys', () => {
  it('nothing in an active cycle: nothing needs feedback', () => {
    expect(said([])).toBe('Nothing needs your feedback right now.');
  });

  it('what was submitted in a closed cycle is not something asked of the person now', () => {
    expect(said([anEntry({ ...SUBMITTED, cycle: CLOSED })])).toBe(
      'Nothing needs your feedback right now.',
    );
  });

  it('every entry submitted: everything asked has been submitted', () => {
    expect(said([anEntry(SUBMITTED), anEntry({ ...SUBMITTED, id: assignmentId(2) })])).toBe(
      'You have submitted everything asked of you.',
    );
  });

  it('one still to do: one thing, and by when', () => {
    expect(said([anEntry(), anEntry({ ...SUBMITTED, id: assignmentId(2) })])).toBe(
      'One thing needs your feedback by 4 Dec 2026.',
    );
  });

  it('two or more still to do, all with one due date: how many, and by when', () => {
    expect(
      said([
        anEntry(),
        anEntry({ id: assignmentId(2), status: 'IN_PROGRESS' }),
        anEntry({ ...SUBMITTED, id: assignmentId(3) }),
      ]),
    ).toBe('Two things need your feedback by 4 Dec 2026.');
  });

  it('two or more still to do, with different due dates: how many, and when the first is due', () => {
    expect(
      said([
        anEntry(),
        anEntry({ id: assignmentId(2) }),
        anEntry({ id: assignmentId(3), cycle: LATER }),
      ]),
    ).toBe('Three things need your feedback. The first is due 4 Dec 2026.');
  });

  it('the earliest due date has passed: how many were due, the date, and that they can still be submitted', () => {
    expect(
      said([
        anEntry({ isOverdue: true }),
        anEntry({ id: assignmentId(2), isOverdue: true }),
        anEntry({ id: assignmentId(3), cycle: LATER }),
      ]),
    ).toBe('Two things were due 4 Dec 2026. You can still submit them.');
  });

  it('one thing overdue is said in the singular', () => {
    expect(said([anEntry({ isOverdue: true })])).toBe(
      'One thing was due 4 Dec 2026. You can still submit it.',
    );
  });

  it('nothing is said to have been due unless the server says that it is overdue', () => {
    // The device may think the date has passed; the server, in product time, does not.
    const page = aLandingPage([anEntry()], '2026-12-25' as DateOnly);

    expect(landingSentence(page)).toContain('needs your feedback by');
  });

  it('a number above ten is a figure', () => {
    const twelve = Array.from({ length: 12 }, (_, index) =>
      anEntry({ id: assignmentId(index + 1) }),
    );

    expect(said(twelve)).toBe('12 things need your feedback by 4 Dec 2026.');
  });

  it('a review session among the entries is one thing, and its due date and overdue state are read from it', () => {
    expect(said([aReviewSession(), anEntry({ id: assignmentId(2) })])).toBe(
      'Two things need your feedback by 4 Dec 2026.',
    );
    expect(said([aReviewSession({ isOverdue: true }), anEntry({ ...SUBMITTED })])).toBe(
      'One thing was due 4 Dec 2026. You can still submit it.',
    );
    expect(said([aReviewSession({ state: 'SUBMITTED' })])).toBe(
      'You have submitted everything asked of you.',
    );
  });

  it('the figure in the sentence is the number of entries still to do in the list', () => {
    const items = [
      anEntry(),
      aReviewSession({ state: 'PARTLY_SUBMITTED' }),
      anEntry({ ...SUBMITTED, id: assignmentId(3) }),
      anEntry({ ...SUBMITTED, id: assignmentId(4), cycle: CLOSED }),
    ];

    expect(stillToDo(aLandingPage(items))).toEqual([items[0], items[1]]);
    expect(said(items)).toContain('Two things need');
  });
});
