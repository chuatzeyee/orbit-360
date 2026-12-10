import type {
  CommentCell,
  QuestionId,
  QuestionResults,
  TextQuestionResults,
} from '@orbit360/contract';
import { commentsKept } from './comments-kept';

/**
 * Comments that say nothing, kept or left out (). A pure function of the released cells, after the minimum.
 */

const Q = '0a000000-0000-4000-8000-000000000002' as QuestionId;

const released = (
  raterGroupType: CommentCell['raterGroupType'],
  comments: readonly string[],
): CommentCell => ({
  raterGroupType,
  outcome: 'RELEASED',
  answerCount: comments.length,
  comments,
});

const text = (cells: readonly CommentCell[]): TextQuestionResults => ({
  id: Q,
  title: 'Suggestions',
  text: 'What should Aisha do?',
  category: 'General',
  type: 'TEXT',
  cells,
});

const WITHHELD: CommentCell = {
  raterGroupType: 'DIRECT_REPORT',
  outcome: 'WITHHELD',
  reason: 'TOO_FEW_ANSWERS',
  minimum: 3,
} as CommentCell;

const NO_ANSWER: CommentCell = {
  raterGroupType: 'MANAGER',
  outcome: 'NO_ANSWER',
} as CommentCell;

const QUESTIONS: readonly QuestionResults[] = [
  text([
    released('SELF', ['NIL']),
    NO_ANSWER,
    released('PEER', ['NIL', ' - ', 'Delegate more', 'nil needed']),
    WITHHELD,
  ]),
];

describe('commentsKept', () => {
  it('keeps every comment under KEEP, returning the questions as they were', () => {
    expect(commentsKept(QUESTIONS, 'KEEP')).toBe(QUESTIONS);
  });

  it('leaves out under LEAVE_OUT the comments that say nothing, each count the comments kept; an identified group left with none reads as no answer', () => {
    const [question] = commentsKept(QUESTIONS, 'LEAVE_OUT') as [
      TextQuestionResults,
    ];

    expect(question.cells).toEqual([
      { raterGroupType: 'SELF', outcome: 'NO_ANSWER' },
      NO_ANSWER,
      released('PEER', ['Delegate more', 'nil needed']),
      WITHHELD,
    ]);
  });

  it('keeps an anonymous group released, with a count of nought, when every comment says nothing', () => {
    const [question] = commentsKept(
      [text([released('PEER', ['NIL', 'n.a.', '-'])])],
      'LEAVE_OUT',
    ) as [TextQuestionResults];

    expect(question.cells).toEqual([released('PEER', [])]);
  });

  it('never turns a withheld cell or a cell with no answer into anything else', () => {
    const [question] = commentsKept(QUESTIONS, 'LEAVE_OUT') as [
      TextQuestionResults,
    ];

    expect(question.cells[1]).toBe(NO_ANSWER);
    expect(question.cells[3]).toBe(WITHHELD);
  });

  it('leaves a question that is not a text question unchanged', () => {
    const rating = {
      id: Q,
      type: 'RATING',
      cells: [],
    } as unknown as QuestionResults;

    expect(commentsKept([rating], 'LEAVE_OUT')[0]).toBe(rating);
  });

  it('does not change the questions it is given', () => {
    const before = JSON.stringify(QUESTIONS);
    commentsKept(QUESTIONS, 'LEAVE_OUT');
    expect(JSON.stringify(QUESTIONS)).toBe(before);
  });
});
