import type {
  AnonymousGroupType,
  IdentifiedGroupType,
  OptionCount,
  RaterGroupType,
  RatingCount,
  ResultGroupOutcome,
  SurveyQuestion,
} from '@orbit360/contract';
import { answerOf, type Answer, type StoredAnswer } from './answers';
import { MoreThanOneIdentifiedResponse } from './failure-reasons';
import { inDrawnOrder, type Draw } from './shuffle';
import {
  average,
  distributionOver,
  isNonEmpty,
  middleValue,
  mostCommonValue,
} from './statistics';

// ─── What the rule is given ─────────────────────────────────────────────────
//
// Two shapes and no others. The rater of a peer or
// a direct report, and every assignment identifier, stop at the inputs
// reader: this file never receives them, so it cannot store or log them.

/** One submitted assignment of an identified group, with the rater it is attributed to. */
export interface IdentifiedResponse {
  readonly raterId: string;
  readonly answers: readonly StoredAnswer[];
}

/** One submitted assignment of an anonymous group: what was answered, and nothing about who. */
export interface AnonymousResponse {
  readonly answers: readonly StoredAnswer[];
}

export type GroupInput =
  | {
      readonly raterGroupType: IdentifiedGroupType;
      readonly responses: readonly IdentifiedResponse[];
    }
  | {
      readonly raterGroupType: AnonymousGroupType;
      /** The minimum that cycle records for the group, and nothing else. */
      readonly minimum: number;
      readonly responses: readonly AnonymousResponse[];
    };

/** One ratee, with one entry for each rater group the cycle uses, in the fixed order. */
export interface RateeInput {
  readonly rateeId: string;
  readonly groups: readonly GroupInput[];
}

// ─── What the rule returns: the rows to store ───────────────────────────────

/** One row of `result_groups`. */
export interface ResultGroupRow {
  readonly rateeId: string;
  readonly raterGroupType: RaterGroupType;
  readonly outcome: ResultGroupOutcome;
  /** `null` unless the group is shown: the number of a withheld group is never held. */
  readonly responseCount: number | null;
  /** The rater of a shown identified group; never set for an anonymous one. */
  readonly attributedRaterId: string | null;
}

/** One row of `aggregated_results`. */
export interface ResultCellRow {
  readonly rateeId: string;
  readonly questionId: string;
  readonly raterGroupType: RaterGroupType;
  readonly withheld: boolean;
  readonly answerCount: number | null;
  readonly mean: number | null;
  readonly median: number | null;
  readonly mode: number | null;
  readonly distribution: readonly RatingCount[] | readonly OptionCount[] | null;
  readonly comments: readonly string[] | null;
}

export interface RateeRows {
  readonly groups: readonly ResultGroupRow[];
  readonly cells: readonly ResultCellRow[];
  /** Stored rows that are not answers by the rule: a number, with no question, ratee or rater. */
  readonly excluded: number;
}

/** The values of a row that holds none: absent, never zero. */
const NO_VALUES = {
  mean: null,
  median: null,
  mode: null,
  distribution: null,
  comments: null,
} as const;

/** The answers of one submitted assignment, by question. */
type Answers = ReadonlyMap<string, Answer>;

/** The questions of the survey, by identifier. */
type QuestionsById = ReadonlyMap<string, SurveyQuestion>;

/** The rows one rater group gives, and the stored rows of it that are not answers. */
interface GroupRows {
  readonly group: ResultGroupRow;
  readonly cells: readonly ResultCellRow[];
  readonly excluded: number;
}

/** The ratee and rater group every row of one group is keyed by. */
interface RowKey {
  readonly rateeId: string;
  readonly raterGroupType: RaterGroupType;
}

/** Step 2: what of an assignment's stored rows is an answer, and how many are not. */
function answersIn(
  stored: readonly StoredAnswer[],
  byId: QuestionsById,
): { readonly answers: Answers; readonly excluded: number } {
  const answers = new Map<string, Answer>();
  let excluded = 0;
  for (const row of stored) {
    const answer = answerOf(row, byId.get(row.questionId));
    if (answer === null) {
      excluded += 1;
    } else {
      answers.set(row.questionId, answer);
    }
  }
  return { answers, excluded };
}

/** The total of stored rows that are not answers, over every assignment read. */
function excludedIn(read: readonly { readonly excluded: number }[]): number {
  return read.reduce((total, { excluded }) => total + excluded, 0);
}

/** A group that is not shown: no count and no rater are held. */
function notShown(key: RowKey, outcome: ResultGroupOutcome): ResultGroupRow {
  return { ...key, outcome, responseCount: null, attributedRaterId: null };
}

/** Step 3, an identified group: no minimum applies, whatever is recorded. */
function identifiedRows(
  key: RowKey,
  group: Exclude<GroupInput, { readonly minimum: number }>,
  questions: readonly SurveyQuestion[],
  byId: QuestionsById,
): GroupRows {
  const read = group.responses.map(({ raterId, answers }) => ({
    raterId,
    ...answersIn(answers, byId),
  }));
  const excluded = excludedIn(read);
  const answered = read.filter(({ answers }) => answers.size > 0);
  if (answered.length > 1) {
    throw new MoreThanOneIdentifiedResponse(key.rateeId, group.raterGroupType);
  }
  if (answered.length === 0) {
    return { group: notShown(key, 'NO_RESPONSE'), cells: [], excluded };
  }
  const [{ raterId, answers }] = answered;
  return {
    group: {
      ...key,
      outcome: 'SHOWN',
      responseCount: 1,
      attributedRaterId: raterId,
    },
    cells: questions.map((question) => {
      const answer = answers.get(question.id);
      return {
        ...key,
        questionId: question.id,
        withheld: false,
        ...valuesOf(question, answer ? [answer] : [], null),
      };
    }),
    excluded,
  };
}

/** Step 4: one question of a shown anonymous group, by the same test. */
function anonymousCell(
  key: RowKey,
  question: SurveyQuestion,
  answers: readonly Answer[],
  minimum: number,
  draw: Draw,
): ResultCellRow {
  return answers.length < minimum
    ? {
        ...key,
        questionId: question.id,
        withheld: true,
        answerCount: null,
        ...NO_VALUES,
      }
    : {
        ...key,
        questionId: question.id,
        withheld: false,
        ...valuesOf(question, answers, draw),
      };
}

/** Step 3, an anonymous group: shown only at the cycle's own minimum. */
function anonymousRows(
  key: RowKey,
  group: Extract<GroupInput, { readonly minimum: number }>,
  questions: readonly SurveyQuestion[],
  byId: QuestionsById,
  draw: Draw,
): GroupRows {
  const { minimum } = group;
  const read = group.responses.map(({ answers }) => answersIn(answers, byId));
  const excluded = excludedIn(read);
  const responses = read
    .map(({ answers }) => answers)
    .filter((answers) => answers.size > 0);
  if (responses.length < minimum) {
    // Withheld entirely. The group's answers are dropped here.
    return { group: notShown(key, 'WITHHELD'), cells: [], excluded };
  }
  return {
    group: {
      ...key,
      outcome: 'SHOWN',
      responseCount: responses.length,
      attributedRaterId: null,
    },
    cells: questions.map((question) =>
      anonymousCell(
        key,
        question,
        responses.flatMap((response) => response.get(question.id) ?? []),
        minimum,
        draw,
      ),
    ),
    excluded,
  };
}

/**
 * The anonymity rule for one ratee (the rules
 * reporting), as a pure function from the submitted
 * assignments to the rows to store. Results are stored already thresholded:
 * what must not be shown is not in what this returns.
 *
 * - A response is a submitted assignment with at least one answer.
 * - An identified group with a response is always shown and attributed; two
 *   responses end the computation and are never averaged.
 * - An anonymous group with fewer responses than its minimum is withheld
 *   entirely: no count, and no row for any question.
 * - Within a shown anonymous group, a question fewer than the minimum
 *   answered is a marker and nothing else.
 * - The same test serves ratings, choices and comments, one rater group and
 *   one question at a time. Each group is handled by itself, so
 *   no value here ever holds the answers of two groups together.
 */
export function computeRatee(
  input: RateeInput,
  questions: readonly SurveyQuestion[],
  draw: Draw,
): RateeRows {
  const byId: QuestionsById = new Map(
    questions.map((question) => [question.id as string, question]),
  );
  const rows = input.groups.map((group) => {
    const key = {
      rateeId: input.rateeId,
      raterGroupType: group.raterGroupType,
    };
    return 'minimum' in group
      ? anonymousRows(key, group, questions, byId, draw)
      : identifiedRows(key, group, questions, byId);
  });
  return {
    groups: rows.map(({ group }) => group),
    cells: rows.flatMap(({ cells }) => cells),
    excluded: excludedIn(rows),
  };
}

/**
 * The values of a released row, by the question's type. `draw` is
 * given for an anonymous group, whose comments are stored in a drawn order.
 */
function valuesOf(
  question: SurveyQuestion,
  answers: readonly Answer[],
  draw: Draw | null,
): Pick<
  ResultCellRow,
  'answerCount' | 'mean' | 'median' | 'mode' | 'distribution' | 'comments'
> {
  const answerCount = answers.length;
  if (answerCount === 0) {
    return { answerCount, ...NO_VALUES };
  }
  switch (question.type) {
    case 'RATING':
      return ratingValuesOf(question, answers);
    case 'MCQ': {
      const chosen = answers.flatMap((answer) =>
        answer.type === 'MCQ' ? [answer.optionIds] : [],
      );
      return {
        ...NO_VALUES,
        answerCount: chosen.length,
        distribution: question.options.map((option) => ({
          optionId: option.id,
          count: chosen.filter((optionIds) => optionIds.includes(option.id))
            .length,
        })),
      };
    }
    case 'TEXT': {
      const written = answers.flatMap((answer) =>
        answer.type === 'TEXT' ? [answer.text] : [],
      );
      return {
        ...NO_VALUES,
        answerCount: written.length,
        comments: draw ? inDrawnOrder(written, draw) : written,
      };
    }
  }
}

/** The values of a released rating row: its average, middle, most common value and distribution. */
function ratingValuesOf(
  question: Extract<SurveyQuestion, { readonly type: 'RATING' }>,
  answers: readonly Answer[],
): ReturnType<typeof valuesOf> {
  const ratings = answers.flatMap((answer) =>
    answer.type === 'RATING' ? [answer.value] : [],
  );
  if (!isNonEmpty(ratings)) {
    return { answerCount: 0, ...NO_VALUES };
  }
  return {
    ...NO_VALUES,
    answerCount: ratings.length,
    mean: average(ratings),
    median: middleValue(ratings),
    mode: mostCommonValue(ratings),
    distribution: distributionOver(ratings, question.scale),
  };
}
