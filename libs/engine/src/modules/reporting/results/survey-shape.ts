import {
  type QuestionId,
  type RatingQuestion,
  type RatingScale,
  type SectionId,
  type SurveyDefinition,
  type SurveyQuestion,
} from '@orbit360/contract';
import type { ScaleRange } from './statistics';

/**
 * What the computation and the report builder need of a survey version: its
 * questions in the version's order, its categories in the order each first
 * appears, and the main scale of the rule.
 */
export interface SurveyShape {
  readonly questions: readonly SurveyQuestion[];
  readonly categories: readonly string[];
  /**
   * The scale shared by the most rating questions, a tie going to the scale
   * of the earliest question; `null` where the version has no rating
   * question. Its two labels are kept only where every main-scale question
   * has the same ones.
   */
  readonly mainScale: RatingScale | null;
  /**
   * The section each question is in, for a template that limits a block to
   * chosen sections. Absent where a shape is written by
   * hand; a block that filters by section then fails as a fault.
   */
  readonly sections?: readonly ShapeSection[];
}

/** One section of a survey version: its identifier and its questions' identifiers, in order. */
export interface ShapeSection {
  readonly sectionId: SectionId;
  readonly questionIds: readonly QuestionId[];
}

/** Two scales are the same scale when their lowest value, highest value and step are equal. */
export function sameScale(a: ScaleRange, b: ScaleRange): boolean {
  return a.min === b.min && a.max === b.max && a.step === b.step;
}

export function surveyShapeOf(definition: SurveyDefinition): SurveyShape {
  const questions = definition.sections.flatMap((section) => section.questions);
  return {
    questions,
    sections: definition.sections.map((section) => ({
      sectionId: section.id,
      questionIds: section.questions.map(({ id }) => id),
    })),
    categories: [...new Set(questions.map((question) => question.category))],
    mainScale: mainScaleOf(
      questions.filter(
        (question): question is RatingQuestion => question.type === 'RATING',
      ),
    ),
  };
}

function mainScaleOf(ratings: readonly RatingQuestion[]): RatingScale | null {
  let main: readonly RatingQuestion[] = [];
  for (const { scale } of ratings) {
    const sharing = ratings.filter((other) => sameScale(other.scale, scale));
    // Strictly more: of two scales that tie, the earlier question's stays.
    if (sharing.length > main.length) {
      main = sharing;
    }
  }
  if (main.length === 0) {
    return null;
  }
  const { min, max, step, minLabel, maxLabel } = main[0].scale;
  const sameLabels = main.every(
    ({ scale }) => scale.minLabel === minLabel && scale.maxLabel === maxLabel,
  );
  return sameLabels
    ? { min, max, step, minLabel, maxLabel }
    : { min, max, step, minLabel: null, maxLabel: null };
}
