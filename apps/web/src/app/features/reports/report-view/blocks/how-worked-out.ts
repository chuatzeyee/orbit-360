import {
  type BasisGroup,
  type DecimalPlaces,
  type ExactFractionText,
  type GroupLabels,
  type OthersAverage,
  type QuestionId,
} from '@orbit360/contract';
import { groupLabel } from './group-label';

// "How this is worked out": the method, each group
// included with its number of ratings, average and weight, the groups not included,
// and the arithmetic in words. Every figure is the text the server sent with the
// basis, or a whole number from it; nothing here rounds. Where a figure as shown is
// not exactly the figure used, the arithmetic writes the exact one ("13 ÷ 4").

/** One group included in the average. */
export interface WorkedOutGroup {
  readonly name: string;
  readonly ratings: number;
  /** Its ratings added up, as a whole number. */
  readonly addedUp: string;
  /** Its own average as shown. */
  readonly figure: string;
  readonly weight: number;
}

/** One question of an average rolled up by the mean of question averages. */
export interface WorkedOutQuestion {
  readonly name: string;
  readonly figure: string;
}

export interface WorkedOut {
  /** Sentences, each with its full stop. */
  readonly method: readonly string[];
  readonly groups: readonly WorkedOutGroup[];
  /** Whether the groups carry weights other than 1 (`GROUP_WEIGHTED`). */
  readonly showWeights: boolean;
  /** Under `QUESTION_MEAN`, each question in the set's order; empty otherwise. */
  readonly questions: readonly WorkedOutQuestion[];
  /** Label lines: a group of the cycle with no rating in it, then a group the template leaves out. */
  readonly notIncluded: readonly string[];
  /** A label line: "(2 × 3.0 + 1 × 4.0) ÷ 3 = 3.3". */
  readonly arithmetic: string;
  /** How the exact average is rounded to the figure shown; `null` where it is exact. */
  readonly rounding: string | null;
}

export interface WorkedOutContext {
  readonly labels: GroupLabels | null;
  readonly places: DecimalPlaces;
  readonly questionName: (id: QuestionId) => string;
}

const DECIMAL = /^(\d+)(?:\.(\d+))?$/;

/** Whether a figure as shown is exactly numerator ÷ denominator. */
function isExactly(
  shown: string,
  numerator: bigint,
  denominator: bigint,
): boolean {
  const match = DECIMAL.exec(shown);
  if (!match || denominator === 0n) return false;
  const decimals = match[2] ?? '';
  const scaled = BigInt(match[1] + decimals);
  return scaled * denominator === numerator * 10n ** BigInt(decimals.length);
}

const wholeOf = (value: number): bigint | null =>
  Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : null;

/** A group's own average as the arithmetic writes it: as shown where that is exact. */
function groupTerm({ sum, ratingCount, shown }: BasisGroup): string {
  const n = wholeOf(sum);
  const d = wholeOf(ratingCount);
  return n !== null && d !== null && isExactly(shown, n, d)
    ? shown
    : `${sum} ÷ ${ratingCount}`;
}

/** A question's average as the arithmetic writes it: as shown where that is exact. */
function fractionTerm(shown: string, exact: ExactFractionText): string {
  return isExactly(shown, BigInt(exact.numerator), BigInt(exact.denominator))
    ? shown
    : `${exact.numerator} ÷ ${exact.denominator}`;
}

/** Terms, each times its weight where any weight is not 1, over the sum of the weights. */
function weighted(
  terms: readonly { readonly term: string; readonly weight: number }[],
  byWeight: boolean,
): string {
  const top = terms
    .map(({ term, weight }) => (byWeight ? `${weight} × ${term}` : term))
    .join(' + ');
  const under = byWeight
    ? terms.reduce((total, { weight }) => total + weight, 0)
    : terms.length;
  return `(${top}) ÷ ${under}`;
}

function pooledArithmetic(groups: readonly BasisGroup[]): string {
  const count = groups.reduce((total, g) => total + g.ratingCount, 0);
  const exact = groups.every((g) => groupTerm(g) === g.shown);
  const top = exact
    ? groups.map((g) => `${g.ratingCount} × ${g.shown}`)
    : groups.map((g) => String(g.sum));
  return `(${top.join(' + ')}) ÷ ${count}`;
}

function arithmeticOf({ basis }: OthersAverage): string {
  if (basis.withinQuestions === 'QUESTION_MEAN') {
    const terms = basis.questions.map((q) => ({
      term: fractionTerm(q.shown, q.exact),
      weight: q.weight,
    }));
    return `${weighted(
      terms,
      terms.some((t) => t.weight !== 1),
    )} = ${basis.shown}`;
  }
  if (basis.method === 'POOLED') {
    return `${pooledArithmetic(basis.groups)} = ${basis.shown}`;
  }
  const terms = basis.groups.map((g) => ({
    term: groupTerm(g),
    weight: g.weight,
  }));
  return `${weighted(terms, basis.method === 'GROUP_WEIGHTED')} = ${basis.shown}`;
}

function methodOf(
  { basis }: OthersAverage,
  labels: GroupLabels | null,
): string[] {
  const others = labels?.others ?? 'others';
  const across: Record<typeof basis.method, string> = {
    POOLED: `Every rating from ${others} counts once: the ratings are added up and divided by how many there are.`,
    GROUP_EQUAL:
      'Each group’s average counts the same, whatever its number of ratings.',
    GROUP_WEIGHTED:
      'Each group’s average counts by the weight the template gives it.',
  };
  return basis.withinQuestions === 'QUESTION_MEAN'
    ? [
        across[basis.method],
        `Each question’s average from ${others} is worked out first, and this average is the mean of them.`,
      ]
    : [across[basis.method]];
}

function roundingOf(
  { basis }: OthersAverage,
  places: DecimalPlaces,
): string | null {
  const { numerator, denominator } = basis.exact;
  if (isExactly(basis.shown, BigInt(numerator), BigInt(denominator)))
    return null;
  const to =
    places === 0
      ? 'a whole number'
      : `${places} decimal ${places === 1 ? 'place' : 'places'}`;
  return `The exact average is ${numerator} ÷ ${denominator}, shown rounded to ${to}.`;
}

/** How one others' average was worked out, in words, from its basis alone. */
export function workedOut(
  others: OthersAverage,
  { labels, places, questionName }: WorkedOutContext,
): WorkedOut {
  const { basis } = others;
  return {
    method: methodOf(others, labels),
    groups: basis.groups.map((g) => ({
      name: groupLabel(labels, g.raterGroupType),
      ratings: g.ratingCount,
      addedUp: String(g.sum),
      figure: g.shown,
      weight: g.weight,
    })),
    showWeights: basis.method === 'GROUP_WEIGHTED',
    questions:
      basis.withinQuestions === 'QUESTION_MEAN'
        ? basis.questions.map((q) => ({
            name: questionName(q.questionId),
            figure: q.shown,
          }))
        : [],
    notIncluded: [
      ...others.groupsNotIncluded.map(
        (type) =>
          `${groupLabel(labels, type)}: no rating from them is in this average`,
      ),
      ...others.excludedByTemplate.map(
        (type) =>
          `${groupLabel(labels, type)}: left out of this average by the template`,
      ),
    ],
    arithmetic: arithmeticOf(others),
    rounding: roundingOf(others, places),
  };
}
