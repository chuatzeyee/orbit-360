import type { DateOnly } from '@orbit360/contract';
import {
  SUBMITTED,
  aLandingPage,
  aReviewSession,
  anEntry,
  assignmentId,
} from '../testing/assignments.fixture';
import { greeting, productHour, visibility } from '../words';
import { landingFigures } from './landing-figures';

describe('landingFigures: the hero of My feedback, counted from the list', () => {
  it('counts a review session once, as one form, and the share of every question answered across active entries', () => {
    const figures = landingFigures(
      aLandingPage([
        aReviewSession({
          progress: {
            answered: 2,
            required: 6,
            answeredCount: 2,
            questionCount: 6,
          },
        }),
        anEntry({
          ...SUBMITTED,
          progress: {
            answered: 4,
            required: 4,
            answeredCount: 4,
            questionCount: 4,
            sections: [],
          },
        }),
      ]),
    );

    expect(figures).toMatchObject({
      toDo: 1,
      done: 1,
      total: 2,
      answered: 60,
      dueIn: 8,
    });
    expect(figures.first?.kind).toBe('REVIEW_SESSION');
  });

  it('counts optional answers: four required answers of 111 questions are not 100 per cent', () => {
    const figures = landingFigures(
      aLandingPage([
        anEntry({
          progress: {
            answered: 4,
            required: 4,
            answeredCount: 4,
            questionCount: 111,
            sections: [],
          },
        }),
      ]),
    );

    expect(figures.answered).toBe(4);
  });

  it('says 100 only when every question is answered, and 0 only when none is', () => {
    const almost = landingFigures(
      aLandingPage([
        anEntry({
          progress: {
            answered: 4,
            required: 4,
            answeredCount: 110,
            questionCount: 111,
            sections: [],
          },
        }),
      ]),
    );
    const barely = landingFigures(
      aLandingPage([
        anEntry({
          progress: {
            answered: 0,
            required: 4,
            answeredCount: 1,
            questionCount: 300,
            sections: [],
          },
        }),
      ]),
    );

    expect(almost.answered).toBe(99);
    expect(barely.answered).toBe(1);
  });

  it('has no share where there is no question, and no days once the date has passed', () => {
    const figures = landingFigures(
      aLandingPage(
        [
          anEntry({
            progress: {
              answered: 0,
              required: 0,
              answeredCount: 0,
              questionCount: 0,
              sections: [],
            },
          }),
        ],
        '2026-12-09' as DateOnly,
      ),
    );

    expect(figures.answered).toBeNull();
    expect(figures.dueIn).toBeNull();
  });

  it('counts nothing from a cycle that is no longer active', () => {
    const figures = landingFigures(
      aLandingPage([
        anEntry({
          ...SUBMITTED,
          id: assignmentId(2),
          cycle: { ...anEntry().assignment.cycle, status: 'CLOSED' },
        }),
      ]),
    );

    expect(figures).toMatchObject({ toDo: 0, done: 0, total: 0, first: null });
  });
});

describe('the words of the Luminous pages', () => {
  it('greets by the hour of the day', () => {
    expect([greeting(8), greeting(12), greeting(17), greeting(18)]).toEqual([
      'Good morning',
      'Good afternoon',
      'Good afternoon',
      'Good evening',
    ]);
  });

  it('reads the hour in product time, whatever the device says', () => {
    expect(productHour(new Date('2026-11-27T01:30:00Z'))).toBe(9);
    expect(productHour(new Date('2026-11-27T16:00:00Z'))).toBe(0);
  });

  it('says in the visibility chip whether the rater’s name is shown, from the server’s word', () => {
    expect(visibility('PEER', true)).toBe(
      'Your peer: your name is not shown',
    );
    expect(visibility('MANAGER', false)).toBe(
      'Reports to you: your name is shown',
    );
    expect(visibility('SELF', false)).toBe(
      'Shown as your own',
    );
  });
});
