// Test support only: the words the server's layout sends under the standard template
// (the API's `rpt/report/template/layout-words.ts`), so that a fixture carries the
// sentences the server would. Nothing in the web client that draws a report imports
// this file: the report view draws the text it is sent and works out none of it.
import type {
  AnonymousGroupWithheld,
  FigureSet,
  OtherGroupType,
  OthersAverage,
  RaterGroupType,
  ReportBlockKind,
  ReportGroup,
} from '@orbit360/contract';

const GROUP_NAME: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'Self',
  MANAGER: 'Manager',
  PEER: 'Peers',
  DIRECT_REPORT: 'Direct reports',
};

const GROUP_IN_A_SENTENCE: Readonly<Record<OtherGroupType, string>> = {
  MANAGER: 'the manager',
  PEER: 'peers',
  DIRECT_REPORT: 'direct reports',
};

const GROUP_POSSESSIVE: Readonly<Record<OtherGroupType, string>> = {
  MANAGER: "The manager's",
  PEER: "Peers'",
  DIRECT_REPORT: "Direct reports'",
};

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

export const numberWord = (count: number): string =>
  NUMBER_WORDS[count - 1] ?? String(count);

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

export const CHIP_LABELS: Readonly<Partial<Record<ReportBlockKind, string>>> = {
  SUMMARY: 'Summary',
  HIGHLIGHTS: 'Highlights',
  BY_COMPETENCY: 'Categories',
  QUESTION_BY_QUESTION: 'Questions',
  COMMENTS: 'Comments',
  ANONYMITY_ACCOUNT: 'Anonymity',
};

export const nothingToShow = (displayName: string): string =>
  `There is nothing to show for ${displayName} in this cycle.`;

export function differenceWords(othersAbove: number): string {
  if (othersAbove === 0) {
    return 'Others agree with self';
  }
  return othersAbove > 0 ? 'others higher' : 'others lower';
}

const notIncluded = (group: OtherGroupType): string =>
  group === 'MANAGER'
    ? 'The manager is not included.'
    : `${GROUP_NAME[group]} are not included.`;

function peopleIn(
  others: OthersAverage,
  groups: readonly ReportGroup[],
): string {
  return list.format(
    others.coverage.map(({ raterGroupType }) => {
      const group = groups.find(
        (candidate) => candidate.raterGroupType === raterGroupType,
      );
      return group?.outcome === 'SHOWN' && 'minimum' in group
        ? `${numberWord(group.responseCount)} ${GROUP_IN_A_SENTENCE[raterGroupType]}`
        : GROUP_IN_A_SENTENCE[raterGroupType];
    }),
  );
}

function partlyCovered(set: FigureSet): readonly string[] {
  return (set.others?.coverage ?? [])
    .filter((entry) => entry.questionsCovered < set.questionCount)
    .map(
      (entry) =>
        `${GROUP_POSSESSIVE[entry.raterGroupType]} answers cover ${numberWord(entry.questionsCovered)} of the ${numberWord(set.questionCount)} questions.`,
    );
}

export function overallSentences(
  overall: FigureSet | null,
  groups: readonly ReportGroup[],
  selfText: string | null,
): readonly string[] {
  if (!overall) {
    return ['This survey has no rating questions, so there is no average.'];
  }
  const self = selfText === null ? [] : [`The self-rating is ${selfText}.`];
  const { others, questionCount } = overall;
  if (!others) {
    return ['No rating from anyone else can be shown.', ...self];
  }
  const span =
    questionCount === 1
      ? 'on one question'
      : `across ${numberWord(questionCount)} questions`;
  return [
    `The average rating from ${peopleIn(others, groups)}, ${span}.`,
    ...partlyCovered(overall),
    ...self,
    ...others.groupsNotIncluded.map(notIncluded),
  ];
}

export function withheldHeading(
  groups: readonly AnonymousGroupWithheld[],
): string {
  const names = groups.map((group, index) =>
    index === 0
      ? GROUP_NAME[group.raterGroupType]
      : GROUP_IN_A_SENTENCE[group.raterGroupType],
  );
  return `${names.join(' and ')} not shown`;
}

export function withheldExplanation(
  groups: readonly AnonymousGroupWithheld[],
): string {
  const why = groups
    .map(
      (group) =>
        `fewer than ${numberWord(group.minimum)} ${GROUP_IN_A_SENTENCE[group.raterGroupType]} responded`,
    )
    .join(' and ');
  return `${why.charAt(0).toUpperCase()}${why.slice(1)}, so their ratings and comments are left out of every figure, chart and export. This is not an error.`;
}

export function neededWords(
  groups: readonly AnonymousGroupWithheld[],
): string | null {
  const minimums = [...new Set(groups.map((group) => group.minimum))];
  return minimums.length === 1 ? `${minimums[0]} needed` : null;
}

export function allQuestionsLabel(questionCount: number): string {
  if (questionCount === 1) {
    return 'The one question';
  }
  return questionCount === 2
    ? 'Both questions'
    : `All ${numberWord(questionCount)} questions`;
}
