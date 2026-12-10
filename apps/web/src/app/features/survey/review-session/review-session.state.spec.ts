import type { Answer, QuestionId } from '@orbit360/contract';
import { NO_ANSWER, type AnswerValue, comment, valueOf } from '../form/answers';
import type { ValueOf } from '../form/progress';
import {
  type Reviewee,
  canSubmitAll,
  conditionOf,
  countOf,
  fieldIdOf,
  firstGap,
  gapsOf,
  namesInWords,
  parseFieldId,
  questionState,
  sectionsAcross,
  stillToGo,
} from './review-session.state';
import {
  ANYTHING_ELSE,
  LIKELY,
  LISE,
  NURUL,
  ONE_THING,
  PATTERN,
  RAJESH,
  REQUIRED,
  SECTION_A,
  SECTION_B,
  STATEMENTS,
  TAN,
  TWELVE,
  answerTo,
  firstAnswered,
} from './testing/review-session.fixture';

function holding(answers: readonly Answer[]): ValueOf {
  const held = new Map<QuestionId, AnswerValue>(
    answers.map((answer) => [answer.questionId, valueOf(answer)]),
  );
  return (questionId) => held.get(questionId) ?? NO_ANSWER;
}

function reviewee(
  name: string,
  position: Reviewee['position'],
  answers: readonly Answer[] = [],
  extra: Partial<Reviewee> = {},
): Reviewee {
  return {
    assignmentId: [TAN, RAJESH, NURUL, LISE][position - 1],
    position,
    name,
    raterGroupType: 'PEER',
    anonymity: { isAnonymous: true, minimum: 3 },
    condition: 'EDITABLE',
    submittedAt: null,
    value: holding(answers),
    ...extra,
  };
}

function four(tan: readonly Answer[] = []): readonly Reviewee[] {
  return [
    reviewee('Tansy Wynn Lowe', 1, tan),
    reviewee('Rajesh Keswick', 2),
    reviewee('Nurul Hartley', 3),
    reviewee('Lise Jo Hurst', 4),
  ];
}

describe('the condition of a reviewee', () => {
  it('is editable in an active cycle until submitted, and never editable in a closed one', () => {
    expect(conditionOf('ACTIVE', 'PENDING')).toBe('EDITABLE');
    expect(conditionOf('ACTIVE', 'IN_PROGRESS')).toBe('EDITABLE');
    expect(conditionOf('ACTIVE', 'SUBMITTED')).toBe('SUBMITTED');
    expect(conditionOf('CLOSED', 'SUBMITTED')).toBe('SUBMITTED');
    expect(conditionOf('CLOSED', 'IN_PROGRESS')).toBe('CLOSED_NOT_SUBMITTED');
    expect(conditionOf('ARCHIVED', 'PENDING')).toBe('CLOSED_NOT_SUBMITTED');
  });
});

describe('counts, by the answered rule of the single-reviewee form', () => {
  it('six of twelve for one reviewee leaves 42 to go; a seventh makes it 41 at once', () => {
    const reviewees = four(firstAnswered(6));

    expect(countOf(TWELVE, reviewees[0])).toMatchObject({
      answered: 6,
      required: 12,
    });
    expect(countOf(TWELVE, reviewees[1])).toMatchObject({
      answered: 0,
      required: 12,
    });
    expect(stillToGo(TWELVE, reviewees)).toEqual({ answered: 6, required: 48 });

    const next = four(firstAnswered(7));
    expect(countOf(TWELVE, next[0]).answered).toBe(7);
    expect(stillToGo(TWELVE, next)).toEqual({ answered: 7, required: 48 });
  });

  it('an answer to an optional question counts in progress, and changes no required figure', () => {
    const before = four(firstAnswered(6));
    const after = four([
      ...firstAnswered(6),
      answerTo(LIKELY, 8),
      answerTo(ANYTHING_ELSE),
    ]);

    expect(countOf(TWELVE, after[0])).toMatchObject({
      answered: 6,
      required: 12,
      answeredCount: 8,
      questionCount: 15,
    });
    expect(countOf(TWELVE, before[0])).toMatchObject({
      answered: 6,
      answeredCount: 6,
    });
    expect(stillToGo(TWELVE, after)).toEqual(stillToGo(TWELVE, before));
  });

  it('a comment of white space only is no answer', () => {
    const blank = reviewee('Nurul Hartley', 3, [
      { questionId: ONE_THING.id, ...comment('   \n ') },
    ]);

    expect(countOf(TWELVE, blank).answered).toBe(0);
    expect(gapsOf(TWELVE, [blank]).map((gap) => gap.question.id)).toContain(
      ONE_THING.id,
    );
  });

  it('counts what is still to go over the reviewees not yet submitted only', () => {
    const reviewees = [
      reviewee('Tansy Wynn Lowe', 1, firstAnswered(12), {
        condition: 'SUBMITTED',
      }),
      reviewee('Rajesh Keswick', 2, firstAnswered(10)),
    ];

    expect(stillToGo(TWELVE, reviewees)).toEqual({
      answered: 10,
      required: 12,
    });
  });

  it('sums each section across the reviewees for the list of sections', () => {
    const sections = sectionsAcross(TWELVE, four(firstAnswered(7)));

    expect(
      sections.map(({ sectionId, answered, required }) => [
        sectionId,
        answered,
        required,
      ]),
    ).toEqual([
      [SECTION_A, 6, 24],
      [SECTION_B, 1, 24],
    ]);
  });
});

describe('what a question says is still needed', () => {
  it('names the reviewee who still lacks a required answer, then says it is answered for all four', () => {
    const question = STATEMENTS[0];
    const answered = [answerTo(question)];
    const three = [
      reviewee('Tansy Wynn Lowe', 1, answered),
      reviewee('Rajesh Keswick', 2, answered),
      reviewee('Nurul Hartley', 3, answered),
      reviewee('Lise Jo Hurst', 4),
    ];

    expect(questionState(question, three)).toEqual({
      words: 'Still needed for Lise Jo Hurst.',
      allIn: false,
    });
    expect(
      questionState(
        question,
        three.map((r) => ({ ...r, value: holding(answered) })),
      ),
    ).toEqual({ words: 'Answered for all four.', allIn: true });
  });

  it('names two and three reviewees as a list in words', () => {
    expect(namesInWords(['Nurul Hartley', 'Lise Jo Hurst'])).toBe(
      'Nurul Hartley and Lise Jo Hurst',
    );
    expect(namesInWords(['A', 'B', 'C'])).toBe('A, B and C');
    expect(questionState(STATEMENTS[0], four()).words).toBe(
      'Still needed for Tansy Wynn Lowe, Rajesh Keswick, Nurul Hartley and Lise Jo Hurst.',
    );
  });

  it('says "both" for two reviewees, and does not wait for a reviewee already submitted', () => {
    const answered = [answerTo(STATEMENTS[0])];
    const two = [
      reviewee('Tansy Wynn Lowe', 1, answered, { condition: 'SUBMITTED' }),
      reviewee('Rajesh Keswick', 2, answered),
    ];

    expect(questionState(STATEMENTS[0], two).words).toBe('Answered for both.');
  });

  it('says of an optional comment that it is written separately for each person, and nothing of another optional question', () => {
    expect(questionState(ANYTHING_ELSE, four())).toEqual({
      words: 'Written separately for each person.',
      allIn: false,
    });
    expect(questionState(LIKELY, four()).words).toBe('');
  });
});

describe('the missing answers, by question and reviewee', () => {
  it('lists the gaps of one section question by question, and reviewee by reviewee within a question', () => {
    const allButTwo = REQUIRED.filter(
      (q) => q.id !== STATEMENTS[7].id && q.id !== PATTERN.id,
    ).map((q) => answerTo(q));
    const reviewees = [
      reviewee('Tansy Wynn Lowe', 1, firstAnswered(12)),
      reviewee('Rajesh Keswick', 2, firstAnswered(12)),
      reviewee('Nurul Hartley', 3, allButTwo),
      reviewee('Lise Jo Hurst', 4, [...allButTwo, answerTo(STATEMENTS[7])]),
    ];

    const gaps = gapsOf(TWELVE, reviewees, { sectionId: SECTION_B });

    expect(gaps.map((gap) => [gap.number, gap.reviewee.name])).toEqual([
      [9, 'Nurul Hartley'],
      [12, 'Nurul Hartley'],
      [12, 'Lise Jo Hurst'],
    ]);
    expect(gaps.every((gap) => gap.section.id === SECTION_B)).toBe(true);
  });

  it('lists the gaps of one reviewee alone', () => {
    const reviewees = four(firstAnswered(12));
    const rajesh = gapsOf(TWELVE, reviewees, { assignmentId: RAJESH });

    expect(rajesh).toHaveLength(12);
    expect(new Set(rajesh.map((gap) => gap.reviewee.name))).toEqual(
      new Set(['Rajesh Keswick']),
    );
  });

  it('lists nothing for a reviewee who is submitted or whose cycle has closed', () => {
    const reviewees = [
      reviewee('Tansy Wynn Lowe', 1, [], { condition: 'SUBMITTED' }),
      reviewee('Rajesh Keswick', 2, [], { condition: 'CLOSED_NOT_SUBMITTED' }),
    ];

    expect(gapsOf(TWELVE, reviewees)).toEqual([]);
  });

  it('finds a reviewee’s first unanswered required question, in a later section too', () => {
    const nurul = reviewee('Nurul Hartley', 3, firstAnswered(8));

    const gap = firstGap(TWELVE, nurul);

    expect(gap?.question.id).toBe(REQUIRED[8].id);
    expect(gap?.section.id).toBe(SECTION_B);
    expect(
      firstGap(TWELVE, reviewee('Nurul Hartley', 3, firstAnswered(12))),
    ).toBeNull();
  });
});

describe('whether "Submit feedback" is available', () => {
  it('is not while a reviewee not yet submitted lacks a required answer', () => {
    expect(canSubmitAll(TWELVE, four(firstAnswered(12)))).toBe(false);
  });

  it('waits for every reviewee not yet submitted and for nobody else', () => {
    const complete = firstAnswered(12);
    const reviewees = [
      reviewee('Tansy Wynn Lowe', 1, complete, { condition: 'SUBMITTED' }),
      reviewee('Rajesh Keswick', 2, complete),
      reviewee('Nurul Hartley', 3, complete),
    ];

    expect(canSubmitAll(TWELVE, reviewees)).toBe(true);
  });

  it('is not once nobody is left to submit', () => {
    const done = [
      reviewee('Tansy Wynn Lowe', 1, firstAnswered(12), {
        condition: 'SUBMITTED',
      }),
    ];

    expect(canSubmitAll(TWELVE, done)).toBe(false);
  });
});

describe('the identifier an input is reached by', () => {
  it('names the reviewee and the question, and is read back to both', () => {
    const fieldId = fieldIdOf(NURUL, STATEMENTS[4].id);

    expect(parseFieldId(fieldId)).toEqual({
      assignmentId: NURUL,
      questionId: STATEMENTS[4].id,
    });
    expect(parseFieldId('question-12')).toBeNull();
  });
});
