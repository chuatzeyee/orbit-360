import {
  fractionToWire,
  roundFigure,
  roundHalfUp,
  type DecimalPlaces,
} from '@orbit360/contract';
import type {
  BasisGroup,
  BasisQuestion,
  CombinedFigures,
  FigureSet,
  GroupFigure,
  MapFigures,
  OtherGroupType,
  OthersAverage,
  QuestionResults,
  QuestionRollUp,
  RaterGroupType,
  RatingCell,
  RatingQuestionResults,
  RatingScale,
  RatingShare,
  ReportGroup,
} from '@orbit360/contract';
import { scaleValues } from '../../results/statistics';
import { markerFor } from './apply-cell-rules';
import { checkScoringBuilt, type FigureSettings } from './options-built';
import { competencySetsOf, mapSetsOf } from './scoring-sets';
import {
  groupFractionOf,
  numberOf,
  othersFractionOf,
  questionOthersOf,
  tallyOf,
  type SetQuestion,
  type Tally,
} from './set-figures';

/**
 * Steps 5 to 9 of the rule: the combined figures of one report, worked
 * out from the cells `applyCellRules` returns and from nothing else, by the
 * template's scoring configuration. It generalises the `combinedFiguresOf`,
 * which the standard configuration reproduces figure for figure (* `standard-equivalence.anonymity.spec.ts`). Built: others' groups chosen
 * from the three, `POOLED` and `GROUP_EQUAL` across groups, the
 * categories or the template's own competencies, `POOLED` and
 * `QUESTION_MEAN` within them at equal weights, and maps,
 * whose figures are the rule over their questions.
 *
 * Every input is a whole-number sum and count taken from released
 * distributions, so each figure is an exact fraction, rounded once by the
 * contract's `roundHalfUp` to the template's places, and each
 * is sent with its `basis` so that it can be recomputed from the same report.
 * A withheld cell has no value here, so no figure can contain
 * one; self is beside others and never inside; no figure
 * covers all raters.
 */

/** What the figures of one report are worked out from. */
export interface ScoringSources {
  readonly questions: readonly QuestionResults[];
  readonly groups: readonly ReportGroup[];
  /** Every category of the survey version, in the order in which each first appears. */
  readonly categories: readonly string[];
  /** `null` where the version has no rating question. */
  readonly mainScale: RatingScale | null;
}

interface GroupTally {
  readonly group: ReportGroup;
  readonly tally: Tally | null;
}

interface CoveredTally {
  readonly raterGroupType: OtherGroupType;
  readonly tally: Tally;
}

/** How one set is worked out: the template's settings and the roll-up for this set. */
interface SetRules {
  readonly settings: FigureSettings;
  readonly rollUp: QuestionRollUp;
}

const isOther = (
  raterGroupType: RaterGroupType,
): raterGroupType is OtherGroupType => raterGroupType !== 'SELF';

const placesOf = (rules: SetRules): DecimalPlaces =>
  rules.settings.display.decimalPlaces;

function groupFigureOf(
  { group, tally }: GroupTally,
  questions: readonly SetQuestion[],
  rules: SetRules,
): GroupFigure {
  const figure = groupFractionOf(questions, group.raterGroupType, rules.rollUp);
  return tally === null || figure === null
    ? markerFor(group)
    : {
        raterGroupType: group.raterGroupType,
        outcome: 'RELEASED',
        average: numberOf(figure),
        ratingCount: tally.count,
        questionsCovered: tally.questionsCovered,
      };
}

/** A group's part in a figure: its pooled sum and count, and its own figure by the roll-up, as shown. */
function basisGroupOf(
  { raterGroupType, tally }: CoveredTally,
  questions: readonly SetQuestion[],
  rules: SetRules,
): BasisGroup {
  const figure = groupFractionOf(questions, raterGroupType, rules.rollUp);
  return {
    raterGroupType,
    sum: tally.sum,
    ratingCount: tally.count,
    weight: 1,
    shown:
      figure === null
        ? roundHalfUp(tally.sum, tally.count, placesOf(rules))
        : roundFigure(figure, placesOf(rules)),
  };
}

/** Under `QUESTION_MEAN`, each question with an others' figure O(q), with its groups' inputs on it alone. */
function basisQuestionsOf(
  questions: readonly SetQuestion[],
  covered: readonly OtherGroupType[],
  rules: SetRules,
): BasisQuestion[] {
  if (rules.rollUp !== 'QUESTION_MEAN') {
    return [];
  }
  const { combineGroups } = rules.settings.scoring;
  const single: SetRules = { ...rules, rollUp: 'POOLED' };
  return questions.flatMap((question): BasisQuestion[] => {
    const figure = questionOthersOf(question, covered, combineGroups);
    if (figure === null) {
      return [];
    }
    const groups = covered.flatMap((raterGroupType): BasisGroup[] => {
      const tally = tallyOf([question], raterGroupType);
      return tally === null
        ? []
        : [basisGroupOf({ raterGroupType, tally }, [question], single)];
    });
    return [
      {
        questionId: question.id,
        weight: question.weight,
        groups,
        exact: fractionToWire(figure),
        shown: roundFigure(figure, placesOf(rules)),
      },
    ];
  });
}

/** The groups among the tallies that may count as others and pass the test, in the fixed order. */
function othersWhere(
  tallies: readonly GroupTally[],
  test: (entry: GroupTally) => boolean,
): OtherGroupType[] {
  return tallies.flatMap((entry): OtherGroupType[] =>
    isOther(entry.group.raterGroupType) && test(entry)
      ? [entry.group.raterGroupType]
      : [],
  );
}

/** How the others' figure was worked out: its method, its groups and questions, and the figure exact and shown. */
function basisOf(
  exact: NonNullable<ReturnType<typeof othersFractionOf>>,
  covered: readonly CoveredTally[],
  questions: readonly SetQuestion[],
  rules: SetRules,
): OthersAverage['basis'] {
  const coveredTypes = covered.map(({ raterGroupType }) => raterGroupType);
  return {
    method: rules.settings.scoring.combineGroups,
    withinQuestions: rules.rollUp,
    groups: covered.map((entry) => basisGroupOf(entry, questions, rules)),
    questions: basisQuestionsOf(questions, coveredTypes, rules),
    exact: fractionToWire(exact),
    shown: roundFigure(exact, placesOf(rules)),
  };
}

/**
 * The others' figure by the template's method and
 * the set's roll-up, with its basis. `null` where no included group has a
 * released rating, never nought.
 */
function othersOf(
  tallies: readonly GroupTally[],
  questions: readonly SetQuestion[],
  rules: SetRules,
): {
  readonly others: OthersAverage | null;
  readonly covered: readonly Tally[];
} {
  const { othersGroups, combineGroups } = rules.settings.scoring;
  const inOthers = (raterGroupType: RaterGroupType): boolean =>
    (othersGroups as readonly RaterGroupType[]).includes(raterGroupType);
  // The groups the cycle uses that make up others, in the fixed order. The
  // check has refused self among them; were it there, it would be counted,
  // and the golden test would fail.
  const covered = tallies.flatMap(({ group, tally }): CoveredTally[] =>
    tally === null || !inOthers(group.raterGroupType)
      ? []
      : [{ raterGroupType: group.raterGroupType as OtherGroupType, tally }],
  );
  const coveredTypes = covered.map(({ raterGroupType }) => raterGroupType);
  const exact = othersFractionOf(
    questions,
    coveredTypes,
    combineGroups,
    rules.rollUp,
  );
  if (exact === null) {
    return { others: null, covered: [] };
  }
  return {
    others: {
      average: numberOf(exact),
      ratingCount: covered.reduce((total, { tally }) => total + tally.count, 0),
      coverage: covered.map(({ raterGroupType, tally }) => ({
        raterGroupType,
        questionsCovered: tally.questionsCovered,
      })),
      groupsNotIncluded: othersWhere(
        tallies,
        ({ group, tally }) => inOthers(group.raterGroupType) && tally === null,
      ),
      excludedByTemplate: othersWhere(
        tallies,
        ({ group }) => !inOthers(group.raterGroupType),
      ),
      basis: basisOf(exact, covered, questions, rules),
    },
    covered: covered.map(({ tally }) => tally),
  };
}

/** The figures of one set of rating questions that share a scale, and the ratings its others' figure covers. */
function figuresOf(
  questions: readonly SetQuestion[],
  groups: readonly ReportGroup[],
  rules: SetRules,
): { readonly set: FigureSet; readonly covered: readonly Tally[] } {
  if (questions.length === 0) {
    return { set: { questionCount: 0, others: null, groups: [] }, covered: [] };
  }
  const tallies = groups.map(
    (group): GroupTally => ({
      group,
      tally: tallyOf(questions, group.raterGroupType),
    }),
  );
  const { others, covered } = othersOf(tallies, questions, rules);
  return {
    set: {
      questionCount: questions.length,
      others,
      groups: tallies.map((entry) => groupFigureOf(entry, questions, rules)),
    },
    covered,
  };
}

/** How many ratings of each value of the main scale the others' figure covers, and their share. */
function spreadOf(
  covered: readonly Tally[],
  ratingCount: number,
  mainScale: RatingScale,
): RatingShare[] {
  if (ratingCount === 0) {
    return [];
  }
  const ratings = covered.flatMap((tally) => tally.ratings);
  return scaleValues(mainScale).map((value) => {
    const count = ratings
      .filter((rating) => rating.value === value)
      .reduce((total, rating) => total + rating.count, 0);
    return { value, count, share: count / ratingCount };
  });
}

/**
 * The combined figures of a report, all on the survey version's main scale:
 * the overall figures with the spread, one set for each
 * competency (the version's categories, or the template's own), and one for
 * each map where the template has maps. `null` where the version has no
 * rating question.
 */
export function scoreFigures(
  sources: ScoringSources,
  settings: FigureSettings,
): CombinedFigures | null {
  checkScoringBuilt(settings.scoring, settings.display);
  const { groups, categories, mainScale } = sources;
  if (mainScale === null) {
    return null;
  }
  const onMainScale = sources.questions.filter(
    (question): question is RatingQuestionResults =>
      question.type === 'RATING' && question.isOnMainScale,
  );
  const rules: SetRules = {
    settings,
    rollUp: settings.scoring.withinCompetency,
  };
  const sets = competencySetsOf(
    settings.scoring.competencies,
    categories,
    onMainScale,
  );
  const overall = figuresOf(sets.overall, groups, rules);
  const maps = settings.maps ?? null;
  return {
    mainScale,
    overall: {
      ...overall.set,
      spread: spreadOf(
        overall.covered,
        overall.set.others?.ratingCount ?? 0,
        mainScale,
      ),
    },
    categories: sets.competencies.map(({ key, questions }) => ({
      category: key,
      ...figuresOf(questions, groups, rules).set,
    })),
    maps:
      maps === null
        ? null
        : mapSetsOf(maps, sets.competencies).map(
            ({ key, questions }): MapFigures => ({
              mapKey: key,
              ...figuresOf(questions, groups, rules).set,
            }),
          ),
  };
}

/** The others' figure for one rating question, on that question's own scale, by the same method; one question is never rolled up. */
export function scoreQuestion(
  cells: readonly RatingCell[],
  groups: readonly ReportGroup[],
  settings: FigureSettings,
): OthersAverage | null {
  checkScoringBuilt(settings.scoring, settings.display);
  const question: SetQuestion = { id: '' as never, cells, weight: 1 };
  return figuresOf([question], groups, { settings, rollUp: 'POOLED' }).set
    .others;
}
