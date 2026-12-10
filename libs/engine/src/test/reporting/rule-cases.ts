import type { SurveyQuestion } from '@orbit360/contract';
import {
  computeRatee,
  type RateeRows,
  type ResultCellRow,
  type ResultGroupRow,
} from '../../modules/reporting/results/compute-ratee';
import { type Draw } from '../../modules/reporting/results/shuffle';
import { surveyShapeOf } from '../../modules/reporting/results/survey-shape';
import {
  definitionOf,
  exampleCycle,
  fourGroups,
  questionId,
  rateeInputOf,
  type ExampleAssignment,
  type ExampleCycle,
  type PersonName,
} from '../../modules/reporting/testing/example-cycles';

/**
 * What the anonymity rule's specs for one ratee share: draws under the test's control, readers of the rows,
 * the withheld shapes, the check that must hold of every set of rows, and a
 * cycle about Aisha.
 */

/** A draw under the test's control: always the first of what is left. */
export const firstLeft: Draw = () => 0;
/** Another draw: always the last of what is left, which leaves the fixed order as it is. */
export const lastLeft: Draw = (bound) => bound - 1;

export const compute = (
  cycle: ExampleCycle,
  ratee: PersonName,
  draw: Draw = firstLeft,
): RateeRows =>
  computeRatee(
    rateeInputOf(cycle, ratee),
    surveyShapeOf(cycle.definition).questions,
    draw,
  );

export const groupOf = (rows: RateeRows, group: string): ResultGroupRow =>
  rows.groups.find((row) => row.raterGroupType === group) as ResultGroupRow;
export const cellsOf = (rows: RateeRows, group: string): ResultCellRow[] =>
  rows.cells.filter((row) => row.raterGroupType === group);
export const cellOf = (
  rows: RateeRows,
  group: string,
  question = 1,
): ResultCellRow =>
  cellsOf(rows, group).find(
    (row) => row.questionId === questionId(question),
  ) as ResultCellRow;

export const WITHHELD_GROUP = {
  outcome: 'WITHHELD',
  responseCount: null,
  attributedRaterId: null,
};
export const WITHHELD_CELL = {
  withheld: true,
  answerCount: null,
  mean: null,
  median: null,
  mode: null,
  distribution: null,
  comments: null,
};

/** What must hold of every set of rows, whatever the case. */
export function expectTheRuleToHold(rows: RateeRows, minimum = 3): void {
  for (const group of rows.groups) {
    const anonymous =
      group.raterGroupType === 'PEER' ||
      group.raterGroupType === 'DIRECT_REPORT';
    if (anonymous) {
      expect(group.attributedRaterId).toBeNull();
      expect(['SHOWN', 'WITHHELD']).toContain(group.outcome);
    }
    if (group.outcome === 'SHOWN') {
      expect(group.responseCount).toBeGreaterThanOrEqual(
        anonymous ? minimum : 1,
      );
    } else {
      expect(group.responseCount).toBeNull();
      expect(group.attributedRaterId).toBeNull();
      expect(cellsOf(rows, group.raterGroupType)).toEqual([]);
    }
  }
  for (const cell of rows.cells) {
    const { rateeId, questionId: question, raterGroupType, ...values } = cell;
    expect([rateeId, question, raterGroupType].every(Boolean)).toBe(true);
    if (cell.withheld) {
      expect(values).toEqual(WITHHELD_CELL);
    } else if (
      raterGroupType === 'PEER' ||
      raterGroupType === 'DIRECT_REPORT'
    ) {
      expect(cell.answerCount).toBeGreaterThanOrEqual(minimum);
    }
  }
}

/** A cycle with one ratee, Aisha, and whatever is said about her. */
export function aboutAisha(
  questions: readonly SurveyQuestion[],
  assignments: ExampleAssignment[],
  minimum = 3,
): ExampleCycle {
  return exampleCycle({
    definition: definitionOf(questions),
    ratees: ['aisha'],
    groups: fourGroups(minimum),
    assignments,
  });
}

export const RATERS: PersonName[] = [
  'ben',
  'chet',
  'devi',
  'ethan',
  'gita',
  'harlan',
];
