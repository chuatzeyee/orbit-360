import type {
  IsoDateTime,
  OptionCount,
  RateeReportDetail,
  RaterGroupType,
  RatingCount,
  ReportExample,
  SurveyDefinition,
  UserId,
} from '@orbit360/contract';
import {
  computeRatee,
  type ResultCellRow,
  type ResultGroupRow,
} from '../../results/compute-ratee';
import { checkSettings } from '../../results/settings-check';
import type { Draw } from '../../results/shuffle';
import { surveyShapeOf } from '../../results/survey-shape';
import type { BoundTemplate } from '../bound-template';
import { buildReport, type ReportHead } from '../report-builder';
import type { StoredCell, StoredGroup, StoredResults } from '../stored-results';
import {
  MANAGERS,
  PEOPLE,
  cycleA,
  cycleB,
  rateeInputOf,
  twoScalesCycle,
  type ExampleCycle,
  type PersonName,
} from './example-cycles';
import { sectionsCycle } from './example-sections';

/**
 * A report built on the product's example data:
 * The rule, then the one report builder, with the template given, in
 * memory. Nothing is read from or written to the database, and no real
 * person's data is in it. The rows the rule returns are read as the
 * stored-results reader reads the tables, so the report is the one a cycle
 * holding these answers would give.
 */

/** Which cycle and ratee each example is. */
const EXAMPLES: Readonly<
  Record<ReportExample, { cycle: () => ExampleCycle; ratee: PersonName }>
> = {
  FIVE_SECTIONS: { cycle: () => sectionsCycle(5), ratee: 'aisha' },
  EIGHT_SECTIONS: { cycle: () => sectionsCycle(8), ratee: 'aisha' },
  CYCLE_A: { cycle: cycleA, ratee: 'aisha' },
  CYCLE_B: { cycle: cycleB, ratee: 'ben' },
  TWO_SCALES: { cycle: twoScalesCycle, ratee: 'aisha' },
};

/** The example cycles' fixed times, so that a preview reads the same each time. */
const EXAMPLE_CLOSED_AT = '2026-06-26T08:00:00.000Z' as IsoDateTime;
const EXAMPLE_COMPUTED_AT = '2026-06-26T08:00:03.000Z' as IsoDateTime;

/** Comments in the order written: an example has no order to hide. */
const firstLeft: Draw = () => 0;

/** What a template previewed on an example is checked against: its survey and the groups its cycle uses. */
export interface ExampleSurvey {
  readonly survey: SurveyDefinition;
  readonly raterGroups: readonly RaterGroupType[];
}

export function exampleSurveyOf(example: ReportExample): ExampleSurvey {
  const cycle = EXAMPLES[example].cycle();
  return {
    survey: cycle.definition,
    raterGroups: checkSettings(cycle.groups).map((g) => g.raterGroupType),
  };
}

/**
 * The example's ratee's report, built with the template given. `unitLevel`
 * is the organisation's own word for the level it writes beside a name, so
 * that an example reads in its words; `null` where it writes none.
 */
export function exampleReport(
  example: ReportExample,
  template: BoundTemplate,
  unitLevel: string | null = 'Department',
): RateeReportDetail {
  const { cycle, ratee } = EXAMPLES[example];
  const report = reportOfCycle(cycle(), ratee, template);
  return {
    ...report,
    ratee: {
      ...report.ratee,
      unit: unitLevel === null ? null : `Example ${unitLevel.toLowerCase()}`,
      unitLevel,
    },
  };
}

/** One ratee's report of a cycle held as the examples are, built with the template given. */
export function reportOfCycle(
  cycle: ExampleCycle,
  ratee: PersonName,
  template: BoundTemplate,
): RateeReportDetail {
  const shape = surveyShapeOf(cycle.definition);
  const rows = computeRatee(
    rateeInputOf(cycle, ratee),
    shape.questions,
    firstLeft,
  );
  return buildReport(
    {
      head: exampleHead(cycle, ratee),
      settings: checkSettings(cycle.groups),
      shape,
      results: {
        groups: rows.groups.map((row) => storedGroupOf(row, ratee)),
        cells: rows.cells.map(storedCellOf),
      } satisfies StoredResults,
    },
    template,
  );
}

function exampleHead(cycle: ExampleCycle, ratee: PersonName): ReportHead {
  const manager = MANAGERS[ratee];
  return {
    cycle: { id: cycle.id, name: cycle.name, closedAt: EXAMPLE_CLOSED_AT },
    ratee: {
      id: PEOPLE[ratee],
      displayName: shownAs(ratee, ratee),
      jobTitle: 'Example job title',
      unit: 'Example department',
      unitLevel: 'Department',
    },
    resultsComputedAt: EXAMPLE_COMPUTED_AT,
    resultsReleased: true,
    recordedManager: manager
      ? { id: PEOPLE[manager], displayName: shownAs(manager, ratee) }
      : null,
  };
}

/**
 * How a person of an example is shown. An example is part of the product (it
 * is what a report design is previewed on), so nobody in it has a name: each
 * is shown by what they are to the reviewee.
 */
function shownAs(name: PersonName, ratee: PersonName): string {
  if (name === ratee) {
    return 'Example reviewee';
  }
  if (MANAGERS[ratee] === name) {
    return 'Example manager';
  }
  return `Example person ${Object.keys(PEOPLE).indexOf(name) + 1}`;
}

/** The example person with this identifier, as the report of this reviewee shows them. */
function personOf(
  id: string,
  ratee: PersonName,
): { id: UserId; displayName: string } {
  const name = (Object.keys(PEOPLE) as PersonName[]).find(
    (person) => PEOPLE[person] === id,
  );
  if (name === undefined) {
    throw new RangeError('An example rater is not one of the example people.');
  }
  return { id: PEOPLE[name], displayName: shownAs(name, ratee) };
}

function storedGroupOf(row: ResultGroupRow, ratee: PersonName): StoredGroup {
  return {
    raterGroupType: row.raterGroupType,
    outcome: row.outcome,
    responseCount: row.responseCount,
    attributedRater:
      row.attributedRaterId === null
        ? null
        : personOf(row.attributedRaterId, ratee),
  };
}

/** One cell as the reader gives it: a distribution is rating counts or option counts, never empty. */
function storedCellOf(row: ResultCellRow): StoredCell {
  const counts =
    row.distribution !== null && row.distribution.length > 0
      ? row.distribution
      : null;
  const isOptions = counts !== null && 'optionId' in counts[0];
  return {
    questionId: row.questionId,
    raterGroupType: row.raterGroupType,
    withheld: row.withheld,
    answerCount: row.answerCount,
    mean: row.mean,
    median: row.median,
    mode: row.mode,
    ratingCounts:
      counts !== null && !isOptions ? (counts as RatingCount[]) : null,
    optionCounts: isOptions ? (counts as OptionCount[]) : null,
    comments: row.comments,
  };
}
