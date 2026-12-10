import {
  choiceQuestion,
  chose,
  rated,
  ratingQuestion,
  submitted,
  textQuestion,
  wrote,
} from '../testing/example-cycles';
import {
  RATERS,
  WITHHELD_CELL,
  WITHHELD_GROUP,
  aboutAisha,
  cellOf,
  cellsOf,
  compute,
  expectTheRuleToHold,
  groupOf,
} from '../../../test/reporting/rule-cases';

// The boundaries of the anonymity rule for one ratee; the rule's cases are in
// `compute-ratee.anonymity.spec.ts`.

describe('the boundaries of the rule, for ratings, choices and comments alike (table)', () => {
  const QUESTIONS = [
    ratingQuestion(1, { isRequired: false }),
    choiceQuestion(2),
    textQuestion(3),
    ratingQuestion(4),
  ];
  const answersTo = (question: number, index: number) =>
    question === 1
      ? rated(1, (index % 5) + 1)
      : question === 2
        ? chose(2, (index % 3) + 1)
        : wrote(3, `Comment number ${index}.`);

  describe.each([3, 5])('with a minimum of %i', (minimum) => {
    it.each([minimum - 1, minimum, minimum + 1])(
      'group boundary: a group of %i responses is withheld below the minimum and shown at or above it, whatever the kind of question',
      (responses) => {
        const cycle = aboutAisha(
          QUESTIONS,
          RATERS.slice(0, responses).map((rater, index) =>
            submitted(
              rater,
              'aisha',
              'PEER',
              answersTo(1, index),
              answersTo(2, index),
              answersTo(3, index),
              rated(4, 4),
            ),
          ),
          minimum,
        );

        const rows = compute(cycle, 'aisha');

        if (responses < minimum) {
          expect(groupOf(rows, 'PEER')).toMatchObject(WITHHELD_GROUP);
          expect(rows.cells).toEqual([]);
        } else {
          expect(groupOf(rows, 'PEER')).toMatchObject({
            outcome: 'SHOWN',
            responseCount: responses,
          });
          expect(cellsOf(rows, 'PEER').map((cell) => cell.answerCount)).toEqual(
            [responses, responses, responses, responses],
          );
        }
        expectTheRuleToHold(rows, minimum);
      },
    );

    it.each([
      [1, 'rating'],
      [2, 'choice'],
      [3, 'text'],
    ])(
      'question boundary: within a shown group, question %i (%s) is withheld one below the minimum and released at and one above it',
      (question) => {
        for (const answers of [minimum - 1, minimum, minimum + 1]) {
          const cycle = aboutAisha(
            QUESTIONS,
            RATERS.slice(0, minimum + 1).map((rater, index) =>
              submitted(
                rater,
                'aisha',
                'DIRECT_REPORT',
                rated(4, 4),
                ...(index < answers ? [answersTo(question, index)] : []),
              ),
            ),
            minimum,
          );

          const rows = compute(cycle, 'aisha');
          const cell = cellOf(rows, 'DIRECT_REPORT', question);

          expect(groupOf(rows, 'DIRECT_REPORT')).toMatchObject({
            outcome: 'SHOWN',
            responseCount: minimum + 1,
          });
          if (answers < minimum) {
            expect(cell).toMatchObject(WITHHELD_CELL);
          } else {
            expect(cell).toMatchObject({
              withheld: false,
              answerCount: answers,
            });
            expect(cell.comments?.length ?? answers).toBe(answers);
          }
          expectTheRuleToHold(rows, minimum);
        }
      },
    );
  });

  it('numbers are never added across rater groups to pass the test: two peers and two direct reports are four raters and release nothing', () => {
    const cycle = aboutAisha(
      QUESTIONS,
      RATERS.slice(0, 4).map((rater, index) =>
        submitted(
          rater,
          'aisha',
          index < 2 ? 'PEER' : 'DIRECT_REPORT',
          answersTo(1, index),
          answersTo(3, index),
          rated(4, 4),
        ),
      ),
    );

    const rows = compute(cycle, 'aisha');

    expect(groupOf(rows, 'PEER')).toMatchObject(WITHHELD_GROUP);
    expect(groupOf(rows, 'DIRECT_REPORT')).toMatchObject(WITHHELD_GROUP);
    expect(rows.cells).toEqual([]);
  });

  it('numbers are never added across questions to pass the test: two answers to each of two questions release neither', () => {
    const cycle = aboutAisha(
      QUESTIONS,
      RATERS.slice(0, 4).map((rater, index) =>
        submitted(
          rater,
          'aisha',
          'PEER',
          rated(4, 4),
          index < 2 ? answersTo(1, index) : answersTo(3, index),
        ),
      ),
    );

    const rows = compute(cycle, 'aisha');

    expect(cellOf(rows, 'PEER', 1)).toMatchObject(WITHHELD_CELL);
    expect(cellOf(rows, 'PEER', 3)).toMatchObject(WITHHELD_CELL);
    expect(cellOf(rows, 'PEER', 4)).toMatchObject({ answerCount: 4 });
  });
});
