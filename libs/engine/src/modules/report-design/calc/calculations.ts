import type {
  Calculation,
  DecimalPlaces,
  RaterGroupType,
} from '@orbit360/contract';
import { differenceWords } from '../../reporting/report/template/layout-words';
import type { ReportWords } from '../../reporting/report/template/layout-labels';
import {
  countShown,
  figureShown,
  isShown,
  markerOf,
  percentShown,
  shareShown,
  textOfUnits,
  unitsOfText,
  type Worked,
} from './format';
import type {
  FigureIn,
  Marker,
  ReleasedCount,
  ReleasedFigure,
  ReleasedGroup,
  ReleasedScaleValue,
  ReleasedSet,
} from './released-types';

/**
 * The calculations of a query, each a pure function of released values and
 * markers. The rule every one keeps: a marker in is a marker out; a result
 * made of several inputs uses the released ones only, exactly as the
 * others' average does, so nothing withheld can be found by subtraction;
 * and a withheld input is never counted as nought.
 */

/** Whose figure a column is: all others together, or one rater group. */
export type Member = 'OTHERS' | RaterGroupType;

/** How results are written: the places of a figure and of a percentage, and the report's words. */
export interface Writing {
  readonly places: DecimalPlaces;
  readonly percentPlaces: DecimalPlaces;
  readonly words: ReportWords;
}

const NO_ANSWER: Marker = { outcome: 'NO_ANSWER' };

/** A member's figure for a set: the others', or one group's; no answer where the cycle does not use the group. */
export function figureOf(set: ReleasedSet, member: Member): ReleasedFigure {
  if (member === 'OTHERS') return set.others;
  return (
    set.members.find((each) => each.raterGroupType === member)?.figure ??
    NO_ANSWER
  );
}

function mean(set: ReleasedSet, member: Member, writing: Writing): Worked {
  const figure = figureOf(set, member);
  return figure.outcome === 'RELEASED'
    ? figureShown(figure, writing.places, set.scale)
    : figure;
}

/** Self against others on the figures as shown: its size without a sign, and its direction in words. */
function gap(set: ReleasedSet, writing: Writing): Worked {
  const self = mean(set, 'SELF', writing);
  const others = mean(set, 'OTHERS', writing);
  if (!isShown(self) || !isShown(others)) {
    return markerOf(
      [self, others].filter((each) => !isShown(each)) as Marker[],
    );
  }
  const othersAbove = others.units - self.units;
  return {
    outcome: 'RELEASED',
    text: textOfUnits(Math.abs(othersAbove), writing.places),
    at: null,
    label: differenceWords(othersAbove, writing.words),
    units: Math.abs(othersAbove),
  };
}

/** The groups other than self with a released figure, in the fixed order, each as shown. */
function shownGroups(
  set: ReleasedSet,
  writing: Writing,
): readonly {
  readonly type: RaterGroupType;
  readonly shown: ReturnType<typeof figureShown>;
}[] {
  return set.members.flatMap(({ raterGroupType, figure }) =>
    raterGroupType !== 'SELF' && figure.outcome === 'RELEASED'
      ? [
          {
            type: raterGroupType,
            shown: figureShown(
              figure,
              writing.places,
              set.scale,
              writing.words.name[raterGroupType],
            ),
          },
        ]
      : [],
  );
}

/** What stands where fewer than two groups have a released figure to compare. */
function tooFewGroups(set: ReleasedSet): Marker {
  return markerOf(
    set.members.flatMap(({ raterGroupType, figure }) =>
      raterGroupType !== 'SELF' && figure.outcome !== 'RELEASED'
        ? [figure]
        : [],
    ),
  );
}

/**
 * The group with the lowest or the highest shown figure, named as a group
 * and never as a person. It ranks released figures only and needs two of
 * them; the first in the fixed order stands among equals.
 */
function extreme(set: ReleasedSet, writing: Writing, sign: 1 | -1): Worked {
  const shown = shownGroups(set, writing);
  if (shown.length < 2) return tooFewGroups(set);
  return shown.reduce((best, each) =>
    sign * (each.shown.units - best.shown.units) > 0 ? each : best,
  ).shown;
}

/** The highest shown group figure less the lowest. */
function spread(set: ReleasedSet, writing: Writing): Worked {
  const shown = shownGroups(set, writing);
  if (shown.length < 2) return tooFewGroups(set);
  const units = shown.map((each) => each.shown.units);
  const size = Math.max(...units) - Math.min(...units);
  return {
    outcome: 'RELEASED',
    text: textOfUnits(size, writing.places),
    at: null,
    label: null,
    units: size,
  };
}

/** The shown mean as a percentage of the scale's range, from the figure as shown. */
function shareOfScale(
  set: ReleasedSet,
  member: Member,
  writing: Writing,
): Worked {
  const shown = mean(set, member, writing);
  if (!isShown(shown) || set.scale === null) {
    return isShown(shown) ? NO_ANSWER : shown;
  }
  const unit = 10 ** writing.places;
  const span = (set.scale.max - set.scale.min) * unit;
  if (span <= 0) return NO_ANSWER;
  const above = Math.max(0, unitsOfText(shown.text) - set.scale.min * unit);
  return percentShown(Math.min(above, span), span, writing.percentPlaces);
}

/** The number of ratings in a member's figure, where it is released. */
function ratings(figure: ReleasedFigure): Worked {
  return figure.outcome === 'RELEASED' ? countShown(figure.count) : figure;
}

/** One calculation for one set of questions and one member. `member` is `null` for a calculation that takes no series. */
export function workSet(
  calculation: Calculation,
  set: ReleasedSet,
  member: Member | null,
  writing: Writing,
): Worked {
  switch (calculation) {
    case 'MEAN':
      return mean(set, member ?? 'OTHERS', writing);
    case 'MEAN_OF_OTHERS':
      return mean(set, 'OTHERS', writing);
    case 'SELF':
      return mean(set, 'SELF', writing);
    case 'GAP':
      return gap(set, writing);
    case 'LOWEST_GROUP':
      return extreme(set, writing, -1);
    case 'HIGHEST_GROUP':
      return extreme(set, writing, 1);
    case 'GROUP_SPREAD':
      return spread(set, writing);
    case 'RESPONSE_COUNT':
      return ratings(figureOf(set, member ?? 'OTHERS'));
    case 'SHARE_OF_SCALE':
      return shareOfScale(set, member ?? 'OTHERS', writing);
    case 'SHARE_OF_RATINGS':
      return NO_ANSWER;
  }
}

/**
 * The responses of the groups that are shown, summed. A withheld group adds
 * nothing and is not counted as nought: the sum is of shown groups and is
 * labelled so. No answer where no group is shown.
 */
export function responsesShown(groups: readonly ReleasedGroup[]): Worked {
  const shown = groups.flatMap(({ state }) =>
    state.outcome === 'SHOWN' ? [state.responseCount] : [],
  );
  if (shown.length === 0) {
    return markerOf(
      groups.flatMap(({ state }): Marker[] =>
        state.outcome === 'WITHHELD'
          ? [{ outcome: 'WITHHELD', minimum: state.minimum }]
          : [],
      ),
    );
  }
  return countShown(shown.reduce((sum, count) => sum + count, 0));
}

/** One calculation for a row that is a rater group: its figure over the overall set, or its responses. */
export function workGroup(
  calculation: Calculation,
  group: ReleasedGroup,
  overall: ReleasedSet | null,
  writing: Writing,
): Worked {
  if (calculation === 'RESPONSE_COUNT') {
    const { state } = group;
    if (state.outcome === 'SHOWN') return countShown(state.responseCount);
    return state.outcome === 'WITHHELD'
      ? { outcome: 'WITHHELD', minimum: state.minimum }
      : NO_ANSWER;
  }
  if (overall === null) return NO_ANSWER;
  return calculation === 'MEAN' || calculation === 'SHARE_OF_SCALE'
    ? workSet(calculation, overall, group.raterGroupType, writing)
    : NO_ANSWER;
}

/** One calculation for a row that is a value of the scale: the member's ratings at it, as a share or as a count. */
export function workValue(
  calculation: Calculation,
  value: ReleasedScaleValue,
  member: Member,
  writing: Writing,
): Worked {
  const count: ReleasedCount =
    member === 'OTHERS'
      ? value.others
      : (value.members.find((each) => each.raterGroupType === member)?.count ??
        NO_ANSWER);
  if (count.outcome !== 'RELEASED') return count;
  if (calculation === 'SHARE_OF_RATINGS') {
    return shareShown(count, writing.percentPlaces);
  }
  return calculation === 'RESPONSE_COUNT' ? countShown(count.count) : NO_ANSWER;
}

export type { FigureIn };
