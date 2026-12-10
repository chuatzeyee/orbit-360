import type {
  AnonymousGroupWithheld,
  AppliedTemplate,
  FigureSet,
  OtherGroupType,
  OthersAverage,
  RaterGroupType,
  ReportBlockKind,
  ReportGroup,
} from '@orbit360/contract';
import { capitalised, PRODUCT_WORDS, type ReportWords } from './layout-labels';

/**
 * The words of a report's layout: today's
 * sentences of the web client (`report-derive.ts`, `report-sentences.ts`,
 * `stand-ins/*`), moved to the server so that the client draws text and
 * works out nothing. A golden test holds them to the
 * client's word for word until deletes the client's copy. A
 * figure arrives here as the text already shown; nothing here rounds.
 * The word "average", never "score", and no ranking.
 */

/** The product's group names; a template's labels are in `ReportWords`. */
export const GROUP_NAME: Readonly<Record<RaterGroupType, string>> =
  PRODUCT_WORDS.name;

const NUMBER_WORDS = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];

/** A number from one to ten as a word; any other in figures. */
export function numberWord(count: number): string {
  return NUMBER_WORDS[count - 1] ?? String(count);
}

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

// ─── The head ───────────────────────────────────────────────────────────────

/** "Built with Standard report, version 1". */
export function templateLine(template: AppliedTemplate): string {
  return `Built with ${template.name}, version ${template.versionNumber}`;
}

/** The label of a block's chip, today's for the standard's blocks; the kinds with none have no chip. */
export const CHIP_LABELS: Readonly<Partial<Record<ReportBlockKind, string>>> = {
  SUMMARY: 'Summary',
  HIGHLIGHTS: 'Highlights',
  BY_COMPETENCY: 'Categories',
  QUESTION_BY_QUESTION: 'Questions',
  COMMENTS: 'Comments',
  ANONYMITY_ACCOUNT: 'Anonymity',
  // Blocks beyond the standard; the standard has none of them.
  STRENGTHS_AND_AREAS: 'Strengths',
  SELF_AND_OTHERS: 'Self and others',
};

/** The rule;. It cannot say that nobody responded. */
export function nothingToShow(displayName: string): string {
  return `There is nothing to show for ${displayName} in this cycle.`;
}

// ─── The summary ────────────────────────────────────────────────────────────

/** The difference between others and self in words, beside its size. */
export function differenceWords(
  othersAbove: number,
  words: ReportWords = PRODUCT_WORDS,
): string {
  if (othersAbove === 0) {
    return `${capitalised(words.others)} agree with ${words.self}`;
  }
  return othersAbove > 0 ? `${words.others} higher` : `${words.others} lower`;
}

const notIncluded = (group: OtherGroupType, words: ReportWords): string =>
  `${capitalised(words.inSentence[group])} ${group === 'MANAGER' ? 'is' : 'are'} not included.`;

/** "the manager and four direct reports": the groups in a figure, with how many people each shown anonymous group is. */
function peopleIn(
  others: OthersAverage,
  groups: readonly ReportGroup[],
  words: ReportWords,
): string {
  return list.format(
    others.coverage.map(({ raterGroupType }) => {
      const group = groups.find(
        (candidate) => candidate.raterGroupType === raterGroupType,
      );
      return group?.outcome === 'SHOWN' && 'minimum' in group
        ? `${numberWord(group.responseCount)} ${words.inSentence[raterGroupType]}`
        : words.inSentence[raterGroupType];
    }),
  );
}

/** "Peers' answers cover one of the two questions.", for each group that does not cover them all. */
function partlyCovered(set: FigureSet, words: ReportWords): readonly string[] {
  return (set.others?.coverage ?? [])
    .filter((entry) => entry.questionsCovered < set.questionCount)
    .map(
      (entry) =>
        `${words.possessive[entry.raterGroupType]} answers cover ${numberWord(entry.questionsCovered)} of the ${numberWord(set.questionCount)} questions.`,
    );
}

/**
 * What the overall figure is: whom it covers and on how many
 * questions, what a group covers where that is not every question, the
 * self-rating beside it as shown, and each group not included. `overall`
 * is `null` where the survey has no rating question.
 */
export function overallSentences(
  overall: FigureSet | null,
  groups: readonly ReportGroup[],
  selfText: string | null,
  words: ReportWords = PRODUCT_WORDS,
): readonly string[] {
  if (!overall) {
    return ['This survey has no rating questions, so there is no average.'];
  }
  const self =
    selfText === null ? [] : [`The ${words.selfRating} is ${selfText}.`];
  const { others, questionCount } = overall;
  if (!others) {
    return ['No rating from anyone else can be shown.', ...self];
  }
  const span =
    questionCount === 1
      ? 'on one question'
      : `across ${numberWord(questionCount)} questions`;
  return [
    `The average rating from ${peopleIn(others, groups, words)}, ${span}.`,
    ...partlyCovered(overall, words),
    ...self,
    ...others.groupsNotIncluded.map((group) => notIncluded(group, words)),
    ...leftOutByTemplate(others.excludedByTemplate, words),
    ...methodSentences(others),
  ];
}

/**
 * The groups the template leaves out of others,
 * said as the template's choice and apart from groups not included for want
 * of a rating. None under the standard.
 */
function leftOutByTemplate(
  groups: readonly OtherGroupType[],
  words: ReportWords,
): readonly string[] {
  if (groups.length === 0) {
    return [];
  }
  const named = list.format(groups.map((group) => words.inSentence[group]));
  return [
    `This report’s template leaves ${named} out of this average.`,
    ...groups.map((group) =>
      group === 'MANAGER'
        ? `${words.possessive[group]} rating is shown separately and is not part of it.`
        : `${words.possessive[group]} ratings are shown separately and are not part of it.`,
    ),
  ];
}

/** How the figure was combined where it is not the standard's way. */
function methodSentences(others: OthersAverage): readonly string[] {
  const { method, withinQuestions } = others.basis;
  return [
    ...(method === 'GROUP_EQUAL'
      ? ['Each group is weighted equally, whatever its number of ratings.']
      : []),
    ...(withinQuestions === 'QUESTION_MEAN'
      ? ['Each question is weighted equally, whatever its number of ratings.']
      : []),
  ];
}

// ─── The withheld notice ───────────────────────────

/** "Direct reports not shown", "Peers and direct reports not shown". */
export function withheldHeading(
  groups: readonly AnonymousGroupWithheld[],
  words: ReportWords = PRODUCT_WORDS,
): string {
  const names = groups.map((group, index) =>
    index === 0
      ? capitalised(words.inSentence[group.raterGroupType])
      : words.inSentence[group.raterGroupType],
  );
  return `${names.join(' and ')} not shown`;
}

/** Why, with the minimum and nothing more: the notice holds no count to tell. */
export function withheldExplanation(
  groups: readonly AnonymousGroupWithheld[],
  words: ReportWords = PRODUCT_WORDS,
): string {
  const why = groups
    .map(
      (group) =>
        `fewer than ${numberWord(group.minimum)} ${words.inSentence[group.raterGroupType]} responded`,
    )
    .join(' and ');
  return `${why.charAt(0).toUpperCase()}${why.slice(1)}, so their ratings and comments are left out of every figure, chart and export. This is not an error.`;
}

/** "3 needed" where every group withheld has the same minimum; `null` otherwise. */
export function neededWords(
  groups: readonly AnonymousGroupWithheld[],
): string | null {
  const minimums = [...new Set(groups.map((group) => group.minimum))];
  return minimums.length === 1 ? `${minimums[0]} needed` : null;
}

// ─── Highlights ────────────────────────────────────────────────

export function highestSentence(
  shown: string,
  count: number,
  plural: string,
  words: ReportWords = PRODUCT_WORDS,
): string {
  return `${capitalised(words.others)} average ${shown}, the highest of ${numberWord(count)} ${plural}.`;
}

export function lowestSentence(
  shown: string,
  count: number,
  plural: string,
  words: ReportWords = PRODUCT_WORDS,
): string {
  return `${capitalised(words.others)} average ${shown}, the lowest of ${numberWord(count)} ${plural}.`;
}

/** A hidden strength: others above self, with the template's words for self below. */
export function selfBelowSentence(
  others: string,
  self: string,
  gapWords: string,
  words: ReportWords = PRODUCT_WORDS,
): string {
  return `${capitalised(words.others)} ${others}, ${words.self} ${self}. ${gapWords}`;
}

/** A blind spot: self above others, with the template's words for self above. */
export function selfAboveSentence(
  others: string,
  self: string,
  gapWords: string,
  words: ReportWords = PRODUCT_WORDS,
): string {
  return `${capitalised(words.self)} ${self}, ${words.others} ${others}. ${gapWords}`;
}

/** The last row of by rater group: all main-scale questions together (today's `allQuestionsLabel`). */
export function allQuestionsLabel(questionCount: number): string {
  if (questionCount === 1) {
    return 'The one question';
  }
  return questionCount === 2
    ? 'Both questions'
    : `All ${numberWord(questionCount)} questions`;
}

/** The template's gap as told: at the figures' places, and never fewer than one (a gap is set in steps of 0.1). */
const gapText = (threshold: number, places: number): string =>
  threshold.toFixed(Math.max(places, 1));

/** The highlights' line under the title. */
export function highlightsNote(
  threshold: number,
  places: number,
  words: ReportWords = PRODUCT_WORDS,
): string {
  return `Categories where ${words.self} and ${words.others} differ by ${gapText(threshold, places)} or more.`;
}

/** The highlights' line where self was rated and no gap reached the threshold. */
export function noGapSentence(
  threshold: number,
  places: number,
  words: ReportWords = PRODUCT_WORDS,
): string {
  return `No gap of ${gapText(threshold, places)} or more between ${words.self} and ${words.others}.`;
}
