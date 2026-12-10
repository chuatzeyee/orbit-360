import {
  IDENTIFIED_GROUP_TYPES,
  roundHalfUp,
  type DecimalPlaces,
  type IdentifiedGroupShown,
  type QuestionOption,
  type QuestionResults,
  type RateeReportDetail,
  type RaterGroupType,
} from '@orbit360/contract';
import type { ExportRow } from './columns';
import { scaleInWords, spreadInWords } from './figures';
import { guarded } from './formula-guard';
import {
  GROUP_NAMES,
  NO,
  NOTHING_SUBMITTED,
  NOT_ANSWERED,
  NO_RATING_FROM_OTHERS,
  NO_RATING_QUESTION,
  QUESTION_TYPES,
  ROW_KINDS,
  YES,
  withheldReason,
} from './words';

/** The middle value and the most common value of one released rating, which a report does not carry. */
export interface RatingExtras {
  readonly questionId: string;
  readonly raterGroupType: RaterGroupType;
  readonly median: number | null;
  readonly mode: number | null;
}

/** What a file is written from: one ratee's report as its builder gives it, and the little a report leaves out. */
export interface ReportForExport {
  readonly report: RateeReportDetail;
  /** The title of each question's section, by the question's identifier. */
  readonly sectionTitles: Readonly<Record<string, string>>;
  readonly ratingExtras: readonly RatingExtras[];
}

/**
 * The rows of one ratee, in order: one Overall row, then for each question
 * and each of its cells one Question row, or for a text question one Comment
 * row for each comment shown or one that is not shown.
 *
 * A pure function of what the report builder gives an export. A result the
 * report withholds arrives as a marker with a reason and a minimum and
 * nothing else, and this function reads nothing else of it. The username is
 * the one value a row holds that the report does not: it comes from the
 * cycle's ratee list.
 */
export function* rowsOf(
  source: ReportForExport,
  revieweeUsername: string,
): Generator<ExportRow> {
  const { report } = source;
  const blank: ExportRow = {
    cycle: report.cycle.name,
    reviewee: report.ratee.displayName,
    revieweeUsername,
    row: ROW_KINDS.OVERALL,
    section: null,
    questionNumber: null,
    question: null,
    category: null,
    questionType: null,
    raterGroup: null,
    reviewer: null,
    shown: NO,
    whyNotShown: null,
    responses: null,
    average: null,
    median: null,
    mostCommon: null,
    scale: null,
    spread: null,
    comment: null,
  };
  yield guardedRow({ ...blank, ...overall(report) });
  for (const [index, question] of report.questions.entries()) {
    const ofQuestion: ExportRow = {
      ...blank,
      row: question.type === 'TEXT' ? ROW_KINDS.COMMENT : ROW_KINDS.QUESTION,
      section: source.sectionTitles[question.id] ?? null,
      questionNumber: index + 1,
      question: question.title,
      category: question.category,
      questionType: QUESTION_TYPES[question.type],
      scale: question.type === 'RATING' ? scaleInWords(question.scale) : null,
    };
    for (const cell of cellsOfQuestion(source, question)) {
      yield guardedRow({ ...ofQuestion, ...cell });
    }
  }
}

type Cell = Partial<ExportRow>;

const IDENTIFIED: readonly RaterGroupType[] = IDENTIFIED_GROUP_TYPES;

/** Every text passes through the formula guard as it enters a row; a figure never does. */
function guardedRow(row: ExportRow): ExportRow {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      typeof value === 'string' ? guarded(value) : value,
    ]),
  ) as unknown as ExportRow;
}

/** The report's overall average, where it shows one; never the ratee's own ratings. */
function overall({ combined }: RateeReportDetail): Cell {
  if (combined === null) {
    return { whyNotShown: NO_RATING_QUESTION };
  }
  const { others } = combined.overall;
  if (others === null) {
    return { whyNotShown: NO_RATING_FROM_OTHERS };
  }
  return {
    raterGroup: others.coverage
      .map(({ raterGroupType }) => GROUP_NAMES[raterGroupType])
      .join(', '),
    shown: YES,
    // The figure the report shows, rounded once at the template's places and
    // never rounded again from the binary average.
    average: Number(others.basis.shown),
    scale: scaleInWords(combined.mainScale),
  };
}

function* cellsOfQuestion(
  source: ReportForExport,
  question: QuestionResults,
): Generator<Cell> {
  for (const cell of question.cells) {
    const ofGroup: Cell = {
      raterGroup: GROUP_NAMES[cell.raterGroupType],
      reviewer: reviewerOf(source.report, cell.raterGroupType),
    };
    if (cell.outcome === 'WITHHELD') {
      const { raterGroupType, reason, minimum } = cell;
      const whyNotShown = withheldReason(raterGroupType, reason, minimum);
      yield { ...ofGroup, whyNotShown };
    } else if (cell.outcome === 'NO_ANSWER') {
      yield { ...ofGroup, whyNotShown: unanswered(source.report, cell) };
    } else {
      for (const released of releasedCells(source, question, cell)) {
        yield { ...ofGroup, ...released };
      }
    }
  }
}

type ReleasedCell = Extract<
  QuestionResults['cells'][number],
  { readonly outcome: 'RELEASED' }
>;

/** The rows of a released cell, told apart by what the cell itself holds. */
function releasedCells(
  source: ReportForExport,
  question: QuestionResults,
  cell: ReleasedCell,
): Cell[] {
  const shown: Cell = { shown: YES };
  if ('distribution' in cell) {
    const extras = source.ratingExtras.find(
      (entry) =>
        entry.questionId === question.id &&
        entry.raterGroupType === cell.raterGroupType,
    );
    if (extras === undefined) {
      throw new Error(
        'The report for an export holds no middle value for a released rating.',
      );
    }
    return [
      {
        ...shown,
        responses: cell.answerCount,
        average: shownAverage(
          cell.distribution,
          source.report.template.display.decimalPlaces,
        ),
        median: extras.median,
        mostCommon: extras.mode,
        spread: spreadInWords(
          cell.distribution.map(({ value, count }) => [String(value), count]),
        ),
      },
    ];
  }
  if ('optionCounts' in cell) {
    const options = question.type === 'MCQ' ? question.options : [];
    const spread = spreadInWords(
      cell.optionCounts.map(({ optionId, count }) => [
        labelOf(options, optionId),
        count,
      ]),
    );
    return [{ ...shown, responses: cell.answerCount, spread }];
  }
  return cell.comments.length === 0
    ? [{ whyNotShown: NOT_ANSWERED }]
    : cell.comments.map((comment) => ({ ...shown, comment }));
}

/** A cell's average as the report shows it: its exact sum over its count, rounded once at the template's places. */
function shownAverage(
  distribution: readonly { readonly value: number; readonly count: number }[],
  places: DecimalPlaces,
): number {
  const sum = distribution.reduce(
    (total, { value, count }) => total + value * count,
    0,
  );
  const count = distribution.reduce((total, entry) => total + entry.count, 0);
  return Number(roundHalfUp(sum, count, places));
}

function labelOf(options: readonly QuestionOption[], optionId: string): string {
  const option = options.find(({ id }) => id === optionId);
  if (option === undefined) {
    throw new Error(
      'The report for an export counts an option its question does not have.',
    );
  }
  return option.text;
}

/**
 * The rater's name, for the self and manager groups where the group is
 * shown, and for no other group whatever its entry holds: the group's type
 * decides, never the presence of a name.
 */
function reviewerOf(
  report: RateeReportDetail,
  group: RaterGroupType,
): string | null {
  if (!IDENTIFIED.includes(group)) {
    return null;
  }
  const entry = report.groups.find(
    (candidate): candidate is IdentifiedGroupShown =>
      candidate.raterGroupType === group && candidate.outcome === 'SHOWN',
  );
  return entry?.rater.displayName ?? null;
}

/** Why an identified group has nothing here: its rater submitted nothing, or left this one unanswered. */
function unanswered(
  report: RateeReportDetail,
  cell: { readonly raterGroupType: 'SELF' | 'MANAGER' },
): string {
  const entry = report.groups.find(
    ({ raterGroupType }) => raterGroupType === cell.raterGroupType,
  );
  return entry?.outcome === 'NO_RESPONSE'
    ? NOTHING_SUBMITTED[cell.raterGroupType]
    : NOT_ANSWERED;
}
