// Test support only: builds a `RateeReportDetail` from invented answers, the way the
// server's report builder does, so that every combined
// figure of a fixture follows from the cells of the same fixture. Nothing in the web
// client that draws a report imports this file.
import {
  exactFraction,
  fractionToWire,
  roundHalfUp,
  STANDARD_APPLIED_TEMPLATE,
} from '@orbit360/contract';
import type {
  AnonymousGroupType,
  CategoryFigures,
  ChoiceQuestionResults,
  CombinedFigures,
  CycleId,
  FigureSet,
  GroupCoverage,
  GroupFigure,
  IsoDateTime,
  NoAnswerMarker,
  OptionId,
  OthersAverage,
  OtherGroupType,
  PersonRef,
  QuestionId,
  QuestionResults,
  RateeReportDetail,
  RatingCell,
  RatingQuestionResults,
  RatingScale,
  RaterGroupType,
  ReleasedRating,
  ReportGroup,
  ReportRatee,
  TextQuestionResults,
  WithheldMarker,
} from '@orbit360/contract';
import {
  reportDesignDefaultsReelDesign,
  reportDesignResolveResolveDesign,
} from '@orbit360/engine';
import { standardLayoutOf } from './standard-layout';

type ByGroup<T> = Partial<Record<RaterGroupType, T>>;

interface Asked {
  readonly title: string;
  readonly text: string;
  readonly category: string;
}

/** A rating question and the ratings given, one for each rater who answered. */
export interface RatingAsked extends Asked {
  readonly type: 'RATING';
  readonly scale?: RatingScale;
  readonly ratings: ByGroup<readonly number[]>;
}

/** A text question and the comments written. */
export interface TextAsked extends Asked {
  readonly type: 'TEXT';
  readonly comments: ByGroup<readonly string[]>;
}

/** A multiple-choice question and, for each rater who answered, the options chosen by position. */
export interface ChoiceAsked extends Asked {
  readonly type: 'MCQ';
  readonly options: readonly string[];
  readonly allowsMultiple?: boolean;
  readonly choices: ByGroup<readonly (readonly number[])[]>;
}

export interface ReportAsked {
  readonly cycleName?: string;
  readonly ratee: ReportRatee;
  readonly recordedManager: PersonRef | null;
  readonly resultsReleased?: boolean;
  readonly groups: readonly ReportGroup[];
  readonly questions: readonly (RatingAsked | TextAsked | ChoiceAsked)[];
}

export const ONE_TO_FIVE: RatingScale = {
  min: 1,
  max: 5,
  step: 1,
  minLabel: 'Never',
  maxLabel: 'Always',
};

type Marker = WithheldMarker | NoAnswerMarker;

/** What stands in a group's place when it has nothing released, or null when its answers are to be shown. */
function markerFor(group: ReportGroup, answers: number): Marker | null {
  const { raterGroupType } = group;
  if (raterGroupType === 'SELF' || raterGroupType === 'MANAGER') {
    return group.outcome === 'SHOWN' && answers > 0
      ? null
      : { raterGroupType, outcome: 'NO_ANSWER' };
  }
  const { minimum } = group as { readonly minimum: number };
  if (group.outcome !== 'SHOWN') {
    return withheld(raterGroupType, 'TOO_FEW_RESPONSES', minimum);
  }
  return answers >= minimum
    ? null
    : withheld(raterGroupType, 'TOO_FEW_ANSWERS', minimum);
}

function withheld(
  raterGroupType: AnonymousGroupType,
  reason: WithheldMarker['reason'],
  minimum: number,
): WithheldMarker {
  return { raterGroupType, outcome: 'WITHHELD', reason, minimum };
}

function valuesOf({ min, max, step }: RatingScale): readonly number[] {
  const count = Math.round((max - min) / step) + 1;
  return Array.from({ length: count }, (_, index) => min + index * step);
}

const sum = (numbers: readonly number[]) =>
  numbers.reduce((total, value) => total + value, 0);

function ratingCell(
  group: ReportGroup,
  given: readonly number[],
  scale: RatingScale,
): RatingCell {
  return (
    markerFor(group, given.length) ?? {
      raterGroupType: group.raterGroupType,
      outcome: 'RELEASED',
      answerCount: given.length,
      average: sum(given) / given.length,
      distribution: valuesOf(scale).map((value) => ({
        value,
        count: given.filter((rating) => rating === value).length,
      })),
    }
  );
}

const isReleased = (cell: RatingCell): cell is ReleasedRating =>
  cell.outcome === 'RELEASED';

const sameScale = (a: RatingScale, b: RatingScale) =>
  a.min === b.min && a.max === b.max && a.step === b.step;

/** The others' average over the released cells of the groups other than self. */
function othersOver(
  questions: readonly RatingQuestionResults[],
  groups: readonly ReportGroup[],
): OthersAverage | null {
  const others = groups
    .map((group) => group.raterGroupType)
    .filter((type): type is OtherGroupType => type !== 'SELF');
  const released = (type: RaterGroupType) =>
    questions
      .map((question) => question.cells.find((c) => c.raterGroupType === type))
      .filter((cell): cell is ReleasedRating => !!cell && isReleased(cell));
  const coverage: readonly GroupCoverage[] = others
    .map((raterGroupType) => ({
      raterGroupType,
      questionsCovered: released(raterGroupType).length,
    }))
    .filter((entry) => entry.questionsCovered > 0);
  const cells = coverage.flatMap((entry) => released(entry.raterGroupType));
  const ratingCount = sum(cells.map((cell) => cell.answerCount));
  // The exact sum of a group's ratings, from its distributions.
  const sumOf = (ratings: readonly ReleasedRating[]) =>
    sum(
      ratings.flatMap((cell) =>
        cell.distribution.map(({ value, count }) => value * count),
      ),
    );
  const groupsOfBasis = coverage.map(({ raterGroupType }) => {
    const ratings = released(raterGroupType);
    const groupSum = sumOf(ratings);
    const groupCount = sum(ratings.map((cell) => cell.answerCount));
    return {
      raterGroupType,
      sum: groupSum,
      ratingCount: groupCount,
      weight: 1,
      shown: roundHalfUp(groupSum, groupCount, 1),
    };
  });
  const total = sumOf(cells);
  return ratingCount === 0
    ? null
    : {
        average:
          sum(cells.map((cell) => cell.average * cell.answerCount)) /
          ratingCount,
        ratingCount,
        coverage,
        groupsNotIncluded: others.filter(
          (type) => !coverage.some((entry) => entry.raterGroupType === type),
        ),
        excludedByTemplate: [],
        basis: {
          method: 'POOLED',
          withinQuestions: 'POOLED',
          groups: groupsOfBasis,
          questions: [],
          exact: fractionToWire(exactFraction(total, ratingCount)),
          shown: roundHalfUp(total, ratingCount, 1),
        },
      };
}

function figureSet(
  questions: readonly RatingQuestionResults[],
  groups: readonly ReportGroup[],
): FigureSet {
  const figures: readonly GroupFigure[] = groups.map((group) => {
    const cells = questions
      .map((question) =>
        question.cells.find((c) => c.raterGroupType === group.raterGroupType),
      )
      .filter((cell): cell is ReleasedRating => !!cell && isReleased(cell));
    const ratingCount = sum(cells.map((cell) => cell.answerCount));
    return (
      markerFor(group, cells.length === 0 ? 0 : Infinity) ?? {
        raterGroupType: group.raterGroupType,
        outcome: 'RELEASED',
        average:
          sum(cells.map((cell) => cell.average * cell.answerCount)) /
          ratingCount,
        ratingCount,
        questionsCovered: cells.length,
      }
    );
  });
  return {
    questionCount: questions.length,
    others: othersOver(questions, groups),
    groups: questions.length === 0 ? [] : figures,
  };
}

function combinedOf(
  questions: readonly QuestionResults[],
  groups: readonly ReportGroup[],
): CombinedFigures | null {
  const rated = questions.filter(
    (question): question is RatingQuestionResults => question.type === 'RATING',
  );
  if (rated.length === 0) {
    return null;
  }
  const onMain = rated.filter((question) => question.isOnMainScale);
  const overall = figureSet(onMain, groups);
  const covered = (overall.others?.coverage ?? []).map(
    (entry) => entry.raterGroupType,
  );
  const counted = onMain.flatMap((question) =>
    question.cells
      .filter(isReleased)
      .filter((cell) =>
        (covered as readonly RaterGroupType[]).includes(cell.raterGroupType),
      ),
  );
  const categories: readonly CategoryFigures[] = [
    ...new Set(questions.map((question) => question.category)),
  ].map((category) => ({
    category,
    ...figureSet(
      onMain.filter((question) => question.category === category),
      groups,
    ),
  }));
  return {
    mainScale: onMain[0].scale,
    overall: {
      ...overall,
      spread: overall.others
        ? valuesOf(onMain[0].scale).map((value) => {
            const count = sum(
              counted.map(
                (cell) =>
                  cell.distribution.find((entry) => entry.value === value)
                    ?.count ?? 0,
              ),
            );
            return {
              value,
              count,
              share: count / (overall.others?.ratingCount ?? 1),
            };
          })
        : [],
    },
    categories,
    maps: null,
  };
}

/** The scale shared by the most rating questions; a tie goes to the earliest question. */
function mainScaleOf(asked: ReportAsked): RatingScale {
  const scales = asked.questions
    .filter((question): question is RatingAsked => question.type === 'RATING')
    .map((question) => question.scale ?? ONE_TO_FIVE);
  const uses = (scale: RatingScale) =>
    scales.filter((other) => sameScale(scale, other)).length;
  return scales.reduce(
    (main, scale) => (uses(scale) > uses(main) ? scale : main),
    scales[0] ?? ONE_TO_FIVE,
  );
}

export function reportOf(asked: ReportAsked): RateeReportDetail {
  const { groups } = asked;
  const mainScale = mainScaleOf(asked);
  const questions: readonly QuestionResults[] = asked.questions.map(
    (question, index): QuestionResults => {
      const stated = {
        id: `q-${index + 1}` as QuestionId,
        title: question.title,
        text: question.text,
        category: question.category,
      };
      if (question.type === 'RATING') {
        const scale = question.scale ?? ONE_TO_FIVE;
        const rated: RatingQuestionResults = {
          ...stated,
          type: 'RATING',
          scale,
          isOnMainScale: sameScale(scale, mainScale),
          others: null,
          cells: groups.map((group) =>
            ratingCell(
              group,
              question.ratings[group.raterGroupType] ?? [],
              scale,
            ),
          ),
        };
        return { ...rated, others: othersOver([rated], groups) };
      }
      if (question.type === 'TEXT') {
        const text: TextQuestionResults = {
          ...stated,
          type: 'TEXT',
          cells: groups.map((group) => {
            const comments = question.comments[group.raterGroupType] ?? [];
            return (
              markerFor(group, comments.length) ?? {
                raterGroupType: group.raterGroupType,
                outcome: 'RELEASED',
                answerCount: comments.length,
                comments,
              }
            );
          }),
        };
        return text;
      }
      const options = question.options.map((text, position) => ({
        id: `q-${index + 1}-o-${position + 1}` as OptionId,
        text,
      }));
      const choice: ChoiceQuestionResults = {
        ...stated,
        type: 'MCQ',
        allowsMultiple: question.allowsMultiple ?? false,
        options,
        cells: groups.map((group) => {
          const chosen = question.choices[group.raterGroupType] ?? [];
          return (
            markerFor(group, chosen.length) ?? {
              raterGroupType: group.raterGroupType,
              outcome: 'RELEASED',
              answerCount: chosen.length,
              optionCounts: options.map((option, position) => ({
                optionId: option.id,
                count: chosen.filter((rater) => rater.includes(position))
                  .length,
              })),
            }
          );
        }),
      };
      return choice;
    },
  );
  const combined = combinedOf(questions, groups);
  const report = {
    cycle: {
      id: 'c-1' as CycleId,
      name: asked.cycleName ?? 'Mid-year 360 review 2026',
      // 26 Jun 2026 in product time, and still 25 Jun for a device eight hours behind UTC.
      closedAt: '2026-06-25T17:30:00.000Z' as IsoDateTime,
    },
    ratee: asked.ratee,
    resultsComputedAt: '2026-06-26T06:32:00.000Z' as IsoDateTime,
    resultsReleased: asked.resultsReleased ?? false,
    recordedManager: asked.recordedManager,
    groups,
    combined,
    questions,
    // Report templates: the standard template, and the layout the server sends under it.
    template: STANDARD_APPLIED_TEMPLATE,
  };
  return {
    ...report,
    // The pages the report is drawn as: the default design, resolved as the server resolves it.
    design: reportDesignResolveResolveDesign.resolveDesign(
      reportDesignDefaultsReelDesign.REEL_REPORT_DESIGN,
      report,
    ),
    layout: standardLayoutOf({
      ratee: asked.ratee,
      groups,
      questions,
      combined,
    }),
  };
}
