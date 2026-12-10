import type {
  FigureRowView,
  QuestionResults,
  RatingQuestionResults,
} from '@orbit360/contract';
import type { LayoutContext } from './layout-blocks';
import { competencyRow, questionRow } from './layout-figures';
import { underMaps } from './layout-map-rows';
import { competenciesOf } from './layout-membership';

/**
 * *Question by question* limited to the template's competencies and shown
 * under them: one row for each
 * competency that holds a question the block shows, its questions as the
 * row's children, in the defined order. A question in no competency is not
 * in the block. Read from the template and the survey version only, never
 * from a cell. Under maps the competencies sit under their
 * map's row, with the map's figure, and a competency in no map
 * after the maps; `questionIds` follow the rows' order.
 */

export interface GroupedQuestions {
  readonly rows: readonly FigureRowView[];
  readonly questionIds: readonly string[];
}

export function groupedQuestions(
  shown: readonly QuestionResults[],
  context: LayoutContext,
): GroupedQuestions {
  const { definition } = context.template;
  const rating = new Map(
    shown
      .filter(
        (question): question is RatingQuestionResults =>
          question.type === 'RATING',
      )
      .map((question) => [question.id as string, question]),
  );
  const figures = context.sources.combined?.categories ?? [];
  const competencyRows = competenciesOf(definition, context.rating).flatMap(
    (competency): FigureRowView[] => {
      const questions = competency.questionIds.flatMap(
        (id) => rating.get(id) ?? [],
      );
      const figure = figures.find(
        ({ category }) => category === competency.key,
      );
      if (questions.length === 0 || !figure) {
        return [];
      }
      return [
        {
          ...competencyRow(figure, context.rating, context.rows),
          children: questions.map((question) =>
            questionRow(question, context.rows),
          ),
        },
      ];
    },
  );
  const rows = underMaps(competencyRows, context, null);
  return { rows, questionIds: rows.flatMap(questionKeysOf) };
}

/** The keys of the question rows under a row, in order. */
function questionKeysOf(row: FigureRowView): string[] {
  return row.itemKind === 'QUESTION'
    ? [row.key]
    : row.children.flatMap(questionKeysOf);
}
