import type {
  ChoiceCell,
  CommentCell,
  NoAnswerMarker,
  QuestionResults,
  RatingCell,
  ReportGroup,
  WithheldMarker,
} from '@orbit360/contract';
import { checkCellRulesBuilt, type CellRules } from './options-built';

/**
 * Steps 2 to 4 of the rule, applied to the cells reporting stored for one
 * ratee and to nothing else: stricter minimums, "not applicable", reversal.
 * A pure function on the server, before anything is sent. It
 * can only turn a released cell into a marker, never the reverse, so
 * the cells it returns are never more than the stored ones.
 *
 * Under the standard template there is no rule to apply, and the cells and
 * groups are the exactly. The stricter minimum for figures
 * (step 2) is applied as the rule would apply it at the
 * effective minimum, the larger of the cycle's and the template's, so a
 * result it withholds reads exactly as one the cycle's minimum withholds.
 * The minimum for comments, reversal and "not applicable" are
 * not built and are refused by name, never ignored.
 */

/** The cells of a report and the groups they belong to, as reporting builds them. */
export interface ReportCells {
  readonly questions: readonly QuestionResults[];
  readonly groups: readonly ReportGroup[];
}

export function applyCellRules(
  cells: ReportCells,
  rules: CellRules,
): ReportCells {
  checkCellRulesBuilt(rules);
  const minimum = rules.minimums.figures;
  if (minimum === null) {
    return { questions: cells.questions, groups: cells.groups };
  }
  const groups = cells.groups.map((group) => raisedGroup(group, minimum));
  return {
    questions: cells.questions.map((question) =>
      raisedQuestion(question, groups),
    ),
    groups,
  };
}

/**
 * An anonymous group under the effective minimum, the larger of its own and
 * the template's: withheld whole where its responses are fewer,
 * with that minimum and nothing else. An identified group has
 * no minimum and is returned as it is.
 */
export function raisedGroup(group: ReportGroup, minimum: number): ReportGroup {
  if (!('minimum' in group)) {
    return group;
  }
  const effective = Math.max(group.minimum, minimum);
  if (group.outcome === 'SHOWN' && group.responseCount < effective) {
    return {
      raterGroupType: group.raterGroupType,
      outcome: 'WITHHELD',
      reason: 'TOO_FEW_RESPONSES',
      minimum: effective,
    };
  }
  return { ...group, minimum: effective };
}

type AnyCell = RatingCell | ChoiceCell | CommentCell;

/** A cell under its group as raised: a marker where the group is withheld or fewer than the minimum answered. */
function raisedCell<C extends AnyCell>(
  cell: C,
  groups: readonly ReportGroup[],
): C | WithheldMarker {
  const group = groups.find(
    ({ raterGroupType }) => raterGroupType === cell.raterGroupType,
  );
  if (!group || !('minimum' in group)) {
    return cell;
  }
  if (group.outcome === 'WITHHELD') {
    return markerFor(group) as WithheldMarker;
  }
  if (cell.outcome === 'RELEASED' && cell.answerCount >= group.minimum) {
    return cell;
  }
  return markerFor(group) as WithheldMarker;
}

function raisedQuestion(
  question: QuestionResults,
  groups: readonly ReportGroup[],
): QuestionResults {
  switch (question.type) {
    case 'RATING':
      return {
        ...question,
        cells: question.cells.map((cell) => raisedCell(cell, groups)),
      };
    case 'MCQ':
      return {
        ...question,
        cells: question.cells.map((cell) => raisedCell(cell, groups)),
      };
    case 'TEXT':
      return {
        ...question,
        cells: question.cells.map((cell) => raisedCell(cell, groups)),
      };
  }
}

/**
 * What stands in a rater group's place where it has nothing released: for an
 * anonymous group a marker with its kind of reason and its minimum and
 * nothing more; for an identified group the statement that
 * there is no answer, never a zero.
 */
export function markerFor(group: ReportGroup): WithheldMarker | NoAnswerMarker {
  if ('minimum' in group) {
    return {
      raterGroupType: group.raterGroupType,
      outcome: 'WITHHELD',
      reason:
        group.outcome === 'WITHHELD' ? 'TOO_FEW_RESPONSES' : 'TOO_FEW_ANSWERS',
      minimum: group.minimum,
    };
  }
  return { raterGroupType: group.raterGroupType, outcome: 'NO_ANSWER' };
}
