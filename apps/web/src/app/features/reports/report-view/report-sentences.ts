// Every sentence of a report the server's layout does not send, as a pure function of
// the report's own data and the figures as the layout sends them. The
// summary's sentences, the highlights and the notice of the groups not shown come
// from the layout.
// A sentence names the reviewee by display name or not at all, names rater groups in
// the plural, and uses no pronoun. The overall figure is an average of ratings and is
// never called anything else.
import type {
  AnonymousGroupType,
  FigureSet,
  GroupFigure,
  IsoDateTime,
  OthersAverage,
  RateeReportDetail,
  RatingQuestionResults,
  ReleasedComments,
  ReportGroup,
  ReportRatee,
} from '@orbit360/contract';
import { formatDate, formatDateTime } from '../../../shared/ui';
import {
  numberWord,
  scaleEnds,
  scaleWords,
} from './format-figure';
import {
  MANAGER_IS_NAMED,
  NOT_SHOWN,
  noResponse,
  notIncluded,
  shownOnlyAsAGroup,
} from './stand-ins/anonymity-words';
import {
  GROUP_IN_A_SENTENCE,
  GROUP_NAME,
  GROUP_POSSESSIVE,
} from './stand-ins/group-words';

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

const capitalised = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

const counted = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

// ─── The head ───────────────────────────────────────────────────────────────

/**
 * "{job title}, {entry beside the name}, {cycle name}, closed {26 Jun 2026}": labels joined by commas,
 * not a sentence, so no full stop. The entry as the server writes it.
 */
export function headLede({ ratee, cycle }: RateeReportDetail): string {
  return [
    ratee.jobTitle,
    ratee.unit,
    `${cycle.name}, closed ${formatDate(cycle.closedAt)}`,
  ]
    .filter(Boolean)
    .join(', ');
}

export function resultsComputed(moment: IsoDateTime): string {
  return `Results computed ${formatDateTime(moment)}`;
}

// ─── Combined figures ───────────────────────────────────────────────────────

/** "the manager and direct reports": the groups whose ratings are in a figure. */
function groupsIn(others: OthersAverage): string {
  return list.format(
    others.coverage.map((entry) => GROUP_IN_A_SENTENCE[entry.raterGroupType]),
  );
}

/** "Peers' answers cover one of the two questions.", for each group that does not cover them all. */
function partlyCovered(set: FigureSet): readonly string[] {
  return (set.others?.coverage ?? [])
    .filter((entry) => entry.questionsCovered < set.questionCount)
    .map(
      (entry) =>
        `${GROUP_POSSESSIVE[entry.raterGroupType]} answers cover ${numberWord(entry.questionsCovered)} of the ${numberWord(set.questionCount)} questions.`,
    );
}

/** A rating question on another scale than the main one, reported on its own with both ends of its scale. */
export function offScaleSentence(
  question: RatingQuestionResults,
  shown: string | null,
): string {
  const { others, scale } = question;
  return others && shown !== null
    ? `On the ${scale.min} to ${scale.max} question, “${question.text}”, ${groupsIn(others)} answered ${shown} on average.`
    : '';
}

/**
 * Under a rating question: the others' average for that one question on its own scale,
 * as the layout sends it, whom it covers and who is not included, and both ends of the
 * scale.
 */
export function questionOthers(
  { others, scale }: RatingQuestionResults,
  shown: string | null,
): readonly string[] {
  return [
    ...(others && shown !== null
      ? [
          `The average from ${groupsIn(others)} is ${shown} ${scaleWords(scale)}.`,
          ...others.groupsNotIncluded.map(notIncluded),
        ]
      : ['No rating from anyone else can be shown.']),
    scaleEnds(scale),
  ];
}

/** Under "By category": which groups are together in the others' average. */
export function othersTogether({ others }: FigureSet): string {
  if (!others) {
    return '';
  }
  const together = others.coverage.length > 1 ? ' together' : '';
  return `${capitalised(groupsIn(others))}${together}, beside the self-rating.`;
}

/** The key of a drawing that sets the others' average beside the self-rating. */
export function othersKey({ others }: FigureSet): string {
  return others ? `${capitalised(groupsIn(others))}, average` : '';
}

/**
 * Beside one category's figure, what is true of it alone: the questions a group covers
 * where that is not all of them, and any group left out of this figure that is in the
 * overall average.
 */
export function figureNotes(
  set: FigureSet,
  overall: FigureSet,
): readonly string[] {
  const leftOutOverall = overall.others?.groupsNotIncluded ?? [];
  return [
    ...partlyCovered(set),
    ...(set.others?.groupsNotIncluded ?? [])
      .filter((group) => !leftOutOverall.includes(group))
      .map(notIncluded),
  ];
}

/** Under one group's figure for a set of questions: "One of two questions", where it does not cover them all. */
export function coverageNote(
  figure: GroupFigure,
  questionCount: number,
): string {
  return figure.outcome === 'RELEASED' &&
    figure.questionsCovered < questionCount
    ? `${capitalised(numberWord(figure.questionsCovered))} of ${numberWord(questionCount)} questions`
    : '';
}

/** Under "By rater group": what the rows of the part are. */
export function splitByGroup(categoryCount: number): string {
  return categoryCount === 1
    ? 'The same category, split by who answered.'
    : `The same ${numberWord(categoryCount)} categories, split by who answered.`;
}

/** Whose ratings the spread covers, and how many: exactly those of the overall average. */
export function spreadSentence({ others }: FigureSet): string {
  if (!others) {
    return '';
  }
  return others.ratingCount === 1
    ? `The one rating from ${groupsIn(others)}.`
    : `All ${others.ratingCount} ratings from ${groupsIn(others)}.`;
}

// ─── Who responded, and how anonymity works ─────────────────────────────────

export interface Responded {
  readonly name: string;
  /** The number of responses of a shown group, with the manager's name; never a number for a group that is not shown. */
  readonly detail: string;
  readonly shown: boolean;
}

export function responded(group: ReportGroup): Responded {
  const name = GROUP_NAME[group.raterGroupType];
  if (group.outcome === 'WITHHELD') {
    return { name, detail: NOT_SHOWN, shown: false };
  }
  if (group.outcome === 'NO_RESPONSE') {
    return { name, detail: noResponse(group.raterGroupType), shown: false };
  }
  const responses = counted(group.responseCount, 'response', 'responses');
  return {
    name,
    detail:
      group.raterGroupType === 'MANAGER' && 'rater' in group
        ? `${responses}, ${group.rater.displayName}`
        : responses,
    shown: true,
  };
}

/** The account of anonymity every report carries, for the groups the cycle uses and its own minimum. */
export function anonymityAccount(
  groups: readonly ReportGroup[],
): readonly string[] {
  const minimums = new Map<number, AnonymousGroupType[]>();
  for (const group of groups) {
    if ('minimum' in group) {
      minimums.set(group.minimum, [
        ...(minimums.get(group.minimum) ?? []),
        group.raterGroupType,
      ]);
    }
  }
  return [
    ...[...minimums].map(([minimum, types]) =>
      shownOnlyAsAGroup(types, minimum),
    ),
    ...(groups.some((group) => group.raterGroupType === 'MANAGER')
      ? [MANAGER_IS_NAMED]
      : []),
  ];
}

// ─── Comments ───────────────────────────────────────────────────────────────

/**
 * Whose comments these are. The reviewee's own are worded by name and never as "yours",
 * because the report is the same for every reader. A caption is a label
 * under the group's name, so it carries no full stop.
 */
export function commentCaption(
  group: ReportGroup,
  cell: ReleasedComments,
  ratee: ReportRatee,
): string {
  if (group.raterGroupType === 'SELF') {
    return `${ratee.displayName}'s own ${cell.answerCount === 1 ? 'comment' : 'comments'}`;
  }
  if ('rater' in group) {
    return `${group.rater.displayName}, not anonymous`;
  }
  return `${counted(cell.answerCount, 'comment', 'comments')}, without names, in no particular order`;
}
