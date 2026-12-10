import {
  roundFigure,
  roundHalfUp,
  type DecimalPlaces,
} from '@orbit360/contract';
import type {
  CategoryFigures,
  CombinedFigureView,
  FigureNoRating,
  FigureNotShown,
  FigureRowView,
  GroupFigure,
  GroupFigureView,
  MapDefinition,
  MapFigures,
  OtherGroupType,
  OverallFigures,
  OthersAverage,
  QuestionRollUp,
  RaterGroupType,
  RatingCell,
  RatingQuestionResults,
  ReportGroup,
} from '@orbit360/contract';
import type { CompetencyMembers } from './layout-membership';
import { groupFractionOf, tallyOf as setTallyOf } from './set-figures';

/**
 * The figures of a report's layout as the text to show (). A group's figure is rounded once, by the contract's
 * `roundHalfUp`, from the whole-number sum and count of its released
 * ratings; an others' figure is the text its `basis` already holds. A
 * figure that does not exist is a marker with no place for a figure, never
 * nought.
 */

/** A figure as shown, read back as a whole number of its last place: "3.8" at 1 place is 38. */
export function unitsOf(shown: string, places: DecimalPlaces): number {
  const [whole, decimals = ''] = shown.split('.');
  if (decimals.length !== places || !/^\d+$/.test(whole + decimals)) {
    throw new RangeError(
      `"${shown}" is not a figure shown at ${places} places`,
    );
  }
  return Number(whole + decimals);
}

/** A whole number of the last place as shown: 2 at 1 place is "0.2". */
export function textOfUnits(units: number, places: DecimalPlaces): string {
  return roundHalfUp(units, 10 ** places, places);
}

/**
 * A share of the others' ratings as a whole percentage: count × 100 ÷ total,
 * rounded once and exactly, a half up. 23 of 40 reads "58%";
 * today's client, rounding a binary 57.49999999999999, reads "57%". The
 * difference appears only at an exact half and is deliberate.
 */
export function shareTextOf(count: number, total: number): string {
  return `${roundHalfUp(count * 100, total, 0)}%`;
}

/**
 * Where an others' figure does not exist: not shown whenever any group it
 * combines that the cycle uses is anonymous, and "No rating" only when all
 * of them are identified. Never a count, never nought.
 */
export function absentOthersView(
  groups: readonly Pick<ReportGroup, 'raterGroupType'>[],
  othersGroups: readonly OtherGroupType[],
): FigureNotShown | FigureNoRating {
  const anonymous = groups.some(
    ({ raterGroupType }) =>
      (othersGroups as readonly RaterGroupType[]).includes(raterGroupType) &&
      (raterGroupType === 'PEER' || raterGroupType === 'DIRECT_REPORT'),
  );
  return anonymous ? { outcome: 'WITHHELD' } : { outcome: 'NO_ANSWER' };
}

/** What the layout shows of an others' figure. */
export function othersView(
  others: OthersAverage | null,
  absent: FigureNotShown | FigureNoRating,
): CombinedFigureView {
  return others === null
    ? absent
    : { outcome: 'RELEASED', text: others.basis.shown, band: null };
}

/** One group's released ratings over a set of rating questions, as a whole-number sum and count. */
function tallyOf(
  questions: readonly Pick<RatingQuestionResults, 'cells'>[],
  raterGroupType: RaterGroupType,
): { readonly sum: number; readonly count: number } {
  return questions
    .flatMap(({ cells }) =>
      cells.flatMap((cell) =>
        cell.raterGroupType === raterGroupType && cell.outcome === 'RELEASED'
          ? cell.distribution
          : [],
      ),
    )
    .reduce(
      (total, { value, count }) => ({
        sum: total.sum + value * count,
        count: total.count + count,
      }),
      { sum: 0, count: 0 },
    );
}

/**
 * One group's figure for a set of rating questions, as shown, by the
 * template's roll-up: pooled, or the mean of the group's
 * question figures. The figure is worked out again from the released cells
 * it came from, by the same exact arithmetic as `scoreFigures`; a count
 * that does not agree with the figure's is a fault.
 */
export function groupView(
  figure: GroupFigure,
  questions: readonly Pick<RatingQuestionResults, 'id' | 'cells'>[],
  settings: Pick<RowSettings, 'places' | 'rollUp'>,
): GroupFigureView {
  if (figure.outcome !== 'RELEASED') {
    return figure;
  }
  const set = questions.map(({ id, cells }) => ({ id, cells, weight: 1 }));
  const tally = setTallyOf(set, figure.raterGroupType);
  const exact = groupFractionOf(set, figure.raterGroupType, settings.rollUp);
  if (tally === null || exact === null || tally.count !== figure.ratingCount) {
    throw new RangeError(
      `The figure of ${figure.raterGroupType} does not agree with its cells`,
    );
  }
  return {
    raterGroupType: figure.raterGroupType,
    outcome: 'RELEASED',
    text: roundFigure(exact, settings.places),
    band: null,
    ratingCount: tally.count,
  };
}

/** One group's cell of one rating question, as shown. */
export function cellView(
  cell: RatingCell,
  places: DecimalPlaces,
): GroupFigureView {
  if (cell.outcome !== 'RELEASED') {
    return cell;
  }
  const { sum, count } = tallyOf([{ cells: [cell] }], cell.raterGroupType);
  return {
    raterGroupType: cell.raterGroupType,
    outcome: 'RELEASED',
    text: roundHalfUp(sum, count, places),
    band: null,
    ratingCount: count,
  };
}

/** What the rows of the layout are worked out with. */
export interface RowSettings {
  readonly places: DecimalPlaces;
  readonly absent: FigureNotShown | FigureNoRating;
  /** How a set's questions are combined. */
  readonly rollUp: QuestionRollUp;
  /** The competencies with their names and questions, in the defined order. */
  readonly competencies: readonly CompetencyMembers[];
  readonly maps: readonly MapDefinition[] | null;
  /** The template's short labels by question. */
  readonly shortLabels: ReadonlyMap<string, string>;
  /** Whether a rating question is in the overall figure: every main-scale question, or under own competencies those in a competency. */
  readonly inOverall: (question: RatingQuestionResults) => boolean;
}

/** The main-scale questions of the given identifiers, in that order. */
function questionsOf(
  ids: readonly string[],
  questions: readonly RatingQuestionResults[],
): RatingQuestionResults[] {
  return ids.flatMap((id) =>
    questions.filter(
      (question) => question.id === id && question.isOnMainScale,
    ),
  );
}

/** A competency's row: the template's competency, or under the standard a category of the survey version. */
export function competencyRow(
  figures: CategoryFigures,
  questions: readonly RatingQuestionResults[],
  settings: RowSettings,
): FigureRowView {
  const member = settings.competencies.find(
    ({ key }) => key === figures.category,
  );
  const inSet = questionsOf(member?.questionIds ?? [], questions);
  return {
    itemKind: 'COMPETENCY',
    key: figures.category,
    name: member?.name ?? figures.category,
    questionCount: figures.questionCount,
    others: othersView(figures.others, settings.absent),
    groups: figures.groups.map((figure) => groupView(figure, inSet, settings)),
    children: [],
  };
}

/** A map's row: its figure by the rule over its competencies' questions, and the rows given under it. */
export function mapRow(
  figures: MapFigures,
  questions: readonly RatingQuestionResults[],
  settings: RowSettings,
  children: readonly FigureRowView[],
): FigureRowView {
  const map = settings.maps?.find(({ key }) => key === figures.mapKey);
  const ids = (map?.competencyKeys ?? []).flatMap(
    (key) =>
      settings.competencies.find((competency) => competency.key === key)
        ?.questionIds ?? [],
  );
  const inSet = questionsOf(ids, questions);
  return {
    itemKind: 'MAP',
    key: figures.mapKey,
    name: map?.name ?? figures.mapKey,
    questionCount: figures.questionCount,
    others: othersView(figures.others, settings.absent),
    groups: figures.groups.map((figure) => groupView(figure, inSet, settings)),
    children,
  };
}

/** A rating question's row, on its own scale, under its short label where the template sets one. */
export function questionRow(
  question: RatingQuestionResults,
  settings: Pick<RowSettings, 'places' | 'absent'> &
    Partial<Pick<RowSettings, 'shortLabels'>>,
): FigureRowView {
  return {
    itemKind: 'QUESTION',
    key: question.id,
    name: settings.shortLabels?.get(question.id) ?? question.title,
    questionCount: 1,
    others: othersView(question.others, settings.absent),
    groups: question.cells.map((cell) => cellView(cell, settings.places)),
    children: [],
  };
}

/** The overall row: every question of the overall figure together, named by the caller. */
export function overallRow(
  overall: OverallFigures,
  name: string,
  questions: readonly RatingQuestionResults[],
  settings: RowSettings,
): FigureRowView {
  const inSet = questions.filter(settings.inOverall);
  return {
    itemKind: 'OVERALL',
    key: 'OVERALL',
    name,
    questionCount: overall.questionCount,
    others: othersView(overall.others, settings.absent),
    groups: overall.groups.map((figure) => groupView(figure, inSet, settings)),
    children: [],
  };
}
