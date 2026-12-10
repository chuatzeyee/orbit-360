import type {
  CompetencyDefinition,
  MapDefinition,
  RatingQuestionResults,
} from '@orbit360/contract';
import type { SetQuestion } from './set-figures';

/**
 * The sets of questions the rule works figures out for (steps 6 and
 * 7): each competency, the overall set and each map. Read from the template
 * and the survey version only, never from a cell, so which sets exist and
 * what they hold cannot depend on a withheld result.
 *
 * - Under the version's categories (the standard), a competency is a
 *   category with its main-scale questions, and the overall set is every
 *   main-scale question.
 * - Under the template's own competencies, a competency
 *   holds the questions it names, in its order, each with its weight; the
 *   overall set is every main-scale question in a competency.
 * - A map holds the questions of its competencies, in order.
 */

/** One competency's set: its key and its questions, each with its weight. */
export interface CompetencySet {
  readonly key: string;
  readonly questions: readonly SetQuestion[];
}

export interface CompetencySets {
  readonly competencies: readonly CompetencySet[];
  readonly overall: readonly SetQuestion[];
}

const atEqualWeight = (question: RatingQuestionResults): SetQuestion => ({
  id: question.id,
  cells: question.cells,
  weight: 1,
});

function ownSetsOf(
  own: readonly CompetencyDefinition[],
  onMainScale: readonly RatingQuestionResults[],
): CompetencySets {
  const byId = new Map(onMainScale.map((question) => [question.id, question]));
  const competencies = own.map(
    ({ key, questions }): CompetencySet => ({
      key,
      questions: questions.flatMap(({ questionId, weight }): SetQuestion[] => {
        const question = byId.get(questionId);
        return question
          ? [{ id: question.id, cells: question.cells, weight }]
          : [];
      }),
    }),
  );
  const named = new Map(
    competencies.flatMap(({ questions }) =>
      questions.map((question) => [question.id, question] as const),
    ),
  );
  return {
    competencies,
    // In the survey's order, each question once with its competency's weight for it.
    overall: onMainScale.flatMap((question) => named.get(question.id) ?? []),
  };
}

/** The competencies and the overall set of a report. */
export function competencySetsOf(
  own: readonly CompetencyDefinition[] | null,
  categories: readonly string[],
  onMainScale: readonly RatingQuestionResults[],
): CompetencySets {
  if (own !== null) {
    return ownSetsOf(own, onMainScale);
  }
  return {
    competencies: categories.map((category) => ({
      key: category,
      questions: onMainScale
        .filter((question) => question.category === category)
        .map(atEqualWeight),
    })),
    overall: onMainScale.map(atEqualWeight),
  };
}

/** Each map's set: the questions of its competencies, in the map's order. */
export function mapSetsOf(
  maps: readonly MapDefinition[],
  competencies: readonly CompetencySet[],
): readonly CompetencySet[] {
  return maps.map(({ key, competencyKeys }) => ({
    key,
    questions: competencyKeys.flatMap(
      (competencyKey) =>
        competencies.find((competency) => competency.key === competencyKey)
          ?.questions ?? [],
    ),
  }));
}
