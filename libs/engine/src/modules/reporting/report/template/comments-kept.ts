import {
  IDENTIFIED_GROUP_TYPES,
  saysNothing,
  type CommentCell,
  type CommentsSayingNothing,
  type QuestionResults,
  type RaterGroupType,
} from '@orbit360/contract';

/**
 * Comments that say nothing, kept or left out.
 *
 * Applied by the report builder to the cells reporting stored, after the
 * template's cell rules and before anything is laid out, counted, sent or
 * exported. Every minimum was already tested on every comment as written
 * when results were computed, so this step only removes text from a
 * released cell: it never turns a withheld cell into a released one, nor a
 * released one into a withheld one, and a group's outcome is untouched.
 *
 * Under `LEAVE_OUT` a released cell keeps the comments that say something
 * and its count becomes theirs. An identified group (self, the manager) left
 * with none reads as having given no answer, as it would had it written
 * nothing; an anonymous group stays released with a count of nought, never
 * as withheld, which would say something untrue about its size.
 */

const isIdentified = (group: RaterGroupType): boolean =>
  (IDENTIFIED_GROUP_TYPES as readonly RaterGroupType[]).includes(group);

function keptCell(cell: CommentCell): CommentCell {
  if (cell.outcome !== 'RELEASED') {
    return cell;
  }
  const comments = cell.comments.filter((comment) => !saysNothing(comment));
  if (comments.length === 0 && isIdentified(cell.raterGroupType)) {
    return {
      raterGroupType:
        cell.raterGroupType as (typeof IDENTIFIED_GROUP_TYPES)[number],
      outcome: 'NO_ANSWER',
    };
  }
  return { ...cell, answerCount: comments.length, comments };
}

/** The report's questions with the comments the template keeps: all under `KEEP`, as given. */
export function commentsKept(
  questions: readonly QuestionResults[],
  setting: CommentsSayingNothing,
): readonly QuestionResults[] {
  if (setting === 'KEEP') {
    return questions;
  }
  return questions.map((question) =>
    question.type !== 'TEXT'
      ? question
      : { ...question, cells: question.cells.map(keptCell) },
  );
}

/** The sentence a file's About sheet gives under `LEAVE_OUT`; the report itself says nothing about it. */
export const LEFT_OUT_SENTENCE =
  'This report’s template leaves out comments that say nothing, such as “NIL” or “-”.';
