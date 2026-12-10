import type {
  DefinitionProblem,
  QuestionId,
  RatingScale,
  ReportTemplateDefinition,
  SurveyQuestion,
} from '@orbit360/contract';
import { sameScale, surveyShapeOf } from '../../reporting/results/survey-shape';
import type { ScaleRange } from '../../reporting/results/statistics';
import { problem } from './problems';
import type { FitTarget } from './fit';

/**
 * The parts of fit that are about scales: every
 * competency question on the main scale, reversed and "not
 * applicable" questions still rating questions on the scale they were
 * checked against with the value at one end, bands
 * written for the main scale and covering it from its lowest value, and a
 * gap no wider than the scale.
 */

type Definition = ReportTemplateDefinition;
type Questions = ReadonlyMap<QuestionId, SurveyQuestion>;

const NOT_IN_VERSION = 'is not in the survey version';

export const questionsOf = (
  survey: FitTarget['survey'],
): ReadonlyMap<QuestionId, SurveyQuestion> =>
  new Map(
    survey.sections.flatMap((s) => s.questions).map((q) => [q.id, q] as const),
  );

/** A question's scale with its "not applicable" value, if at one end, removed. */
function scaleWithout(
  scale: RatingScale,
  notApplicable: number | undefined,
): ScaleRange {
  if (notApplicable === scale.min) {
    return { ...scale, min: scale.min + scale.step };
  }
  if (notApplicable === scale.max) {
    return { ...scale, max: scale.max - scale.step };
  }
  return scale;
}

// ─── Competencies on the main scale ─────────────────────────────────────────

export function mainScaleProblems(
  d: Definition,
  t: FitTarget,
): readonly DefinitionProblem[] {
  const questions = questionsOf(t.survey);
  const main = surveyShapeOf(t.survey).mainScale;
  const notApplicable = new Map(
    d.scoring.notApplicable.map((n) => [n.questionId, n.value] as const),
  );
  return (d.scoring.competencies ?? []).flatMap((c, ci) =>
    c.questions.flatMap(({ questionId }, qi) => {
      const path = `scoring.competencies.${ci}.questions.${qi}.questionId`;
      const q = questions.get(questionId);
      if (q === undefined) {
        return [
          problem(path, `"${c.name}" names a question that ${NOT_IN_VERSION}.`),
        ];
      }
      if (q.type !== 'RATING') {
        return [
          problem(
            path,
            `"${c.name}" names "${q.title}", which is not a rating question: a competency can combine only questions on the main scale.`,
          ),
        ];
      }
      const onMain =
        main !== null &&
        sameScale(scaleWithout(q.scale, notApplicable.get(questionId)), main);
      return onMain
        ? []
        : [
            problem(
              path,
              `"${c.name}" names "${q.title}", whose scale is not the survey’s main scale: a competency can combine only questions on the main scale.`,
            ),
          ];
    }),
  );
}

// ─── Reversed and "not applicable" questions ────────────────────────────────

export function reversedAndNotApplicableProblems(
  d: Definition,
  t: FitTarget,
): readonly DefinitionProblem[] {
  const questions = questionsOf(t.survey);
  const checked = questionsOf(t.checkedAgainst ?? t.survey);
  return [
    ...d.scoring.reversedQuestionIds.flatMap((id, i) =>
      ratingProblems(
        id,
        `scoring.reversedQuestionIds.${i}`,
        questions,
        checked,
        'reversed',
      ),
    ),
    ...d.scoring.notApplicable.flatMap(({ questionId, value }, i) => {
      const at = `scoring.notApplicable.${i}`;
      const found = ratingProblems(
        questionId,
        `${at}.questionId`,
        questions,
        checked,
        'given a value that means not applicable',
      );
      const q = questions.get(questionId);
      if (found.length > 0 || q?.type !== 'RATING') return found;
      return value === q.scale.min || value === q.scale.max
        ? []
        : [
            problem(
              `${at}.value`,
              `The value that means not applicable for "${q.title}" must be the lowest or the highest value of its scale, ${q.scale.min} or ${q.scale.max}.`,
            ),
          ];
    }),
  ];
}

function ratingProblems(
  id: QuestionId,
  path: string,
  questions: Questions,
  checked: Questions,
  what: string,
): readonly DefinitionProblem[] {
  const q = questions.get(id);
  if (q === undefined) {
    return [problem(path, `A question ${what} ${NOT_IN_VERSION}.`)];
  }
  if (q.type !== 'RATING') {
    return [
      problem(
        path,
        `"${q.title}" is ${what}, but it is not a rating question.`,
      ),
    ];
  }
  const before = checked.get(id);
  return before?.type === 'RATING' && sameScale(before.scale, q.scale)
    ? []
    : [
        problem(
          path,
          `"${q.title}" is ${what}, but its scale is not the one the template was checked against.`,
        ),
      ];
}

// ─── Bands and the gap ──────────────────────────────────────────────────────

/** The range bands and the gap are written on: 0 to 100 as a percentage, else the main scale. */
function shownRange(d: Definition, t: FitTarget): ScaleRange | null {
  if (d.display.figures === 'PERCENT_OF_RANGE') {
    return { min: 0, max: 100, step: 1 };
  }
  return surveyShapeOf(t.survey).mainScale;
}

/** Bands written for the main scale, the first from its lowest value, none above its highest. */
export function bandFitProblems(
  d: Definition,
  t: FitTarget,
): readonly DefinitionProblem[] {
  if (d.bandSets.length === 0) return [];
  const range = shownRange(d, t);
  if (range === null) {
    return [
      problem(
        'bandSets',
        'The survey version has no rating question, so it has no main scale for bands.',
      ),
    ];
  }
  const checkedMain =
    t.checkedAgainst === null
      ? null
      : surveyShapeOf(t.checkedAgainst).mainScale;
  if (
    d.display.figures === 'NATIVE' &&
    checkedMain !== null &&
    !sameScale(checkedMain, range)
  ) {
    return [
      problem(
        'bandSets',
        `The bands were written for another scale, ${checkedMain.min} to ${checkedMain.max}; this survey version’s main scale is ${range.min} to ${range.max}.`,
      ),
    ];
  }
  return d.bandSets.flatMap((set, si) =>
    set.bands.flatMap((band, bi) => {
      const path = `bandSets.${si}.bands.${bi}.lowerBound`;
      if (bi === 0 && band.lowerBound !== range.min) {
        return [
          problem(
            path,
            `The first band of "${set.name}" must start at the lowest value of the main scale, ${range.min}.`,
          ),
        ];
      }
      return band.lowerBound > range.max
        ? [
            problem(
              path,
              `The band "${band.label}" starts above the highest value of the main scale, ${range.max}.`,
            ),
          ]
        : [];
    }),
  );
}

/** A gap threshold no wider than the scale. */
export function gapFitProblems(
  d: Definition,
  t: FitTarget,
): readonly DefinitionProblem[] {
  const range = shownRange(d, t);
  if (range === null) return [];
  const width = range.max - range.min;
  return d.gap.threshold > width + 1e-9
    ? [
        problem(
          'gap.threshold',
          `The gap between self and others can be at most the width of the main scale, ${width}.`,
        ),
      ]
    : [];
}
