import type {
  AnonymousGroupType,
  OtherGroupType,
  QuestionId,
  RateeReportDetail,
  RaterGroupType,
  RatingQuestionResults,
  ReleasedRating,
} from '@orbit360/contract';

/**
 * A guided reading of a person's own report: what stands out, where self
 * and others differ, where one group's ratings are spread wide, which
 * questions have comments, and fixed questions to think about. A pure
 * function of the report as it was sent, read from released cells only.
 *
 * It holds no comment text, names no writer, counts no writers, and of a
 * group that is not shown it holds the group's type and nothing else: the
 * report's types have no place for a withheld figure, so none can be read.
 */

/** One question that stands out, with the figure the report already shows for it. */
export interface GuideItem {
  /** The question's id. */
  readonly key: string;
  readonly title: string;
  /** The others' average as the report shows it. */
  readonly figure: string;
}

export type GapDirection = 'HIGHER' | 'LOWER';

/** Self beside one group on one question, where the two differ by a step of the scale or more. */
export interface GuideGap {
  readonly questionId: QuestionId;
  readonly title: string;
  readonly group: OtherGroupType;
  /** Whether self is higher or lower than the group. */
  readonly direction: GapDirection;
  readonly self: string;
  readonly other: string;
}

/** One anonymous group's ratings of one question, where they lie at least half the scale apart. */
export interface GuideSpread {
  readonly questionId: QuestionId;
  readonly title: string;
  readonly group: AnonymousGroupType;
  readonly lowest: number;
  readonly highest: number;
}

/** A text question with released comments, and the groups whose comments are released. */
export interface GuideComments {
  readonly questionId: QuestionId;
  readonly title: string;
  readonly groups: readonly RaterGroupType[];
}

export const GUIDE_STEPS = [
  'STRENGTHS',
  'GAPS',
  'SPREAD',
  'COMMENTS',
  'PLAN',
] as const;
export type GuideStep = (typeof GUIDE_STEPS)[number];

/** The questions a reader is asked, by what they are looking at. Orbit's own wording. */
export const REFLECTION = {
  strengths: [
    'When did this last show?',
    'Who gains when you do this?',
    'Where else could you use it?',
  ],
  lowest: [
    'Which recent situation might this describe?',
    'What would a higher rating look like in practice?',
    'What gets in the way?',
  ],
  gapHigher: [
    'What do you see that others may not?',
    'Whom could you ask about this?',
  ],
  gapLower: ['What do others value here that you discount?'],
  // About situations, never about people: a question that asks "with whom"
  // invites the reader to guess who gave the low rating.
  spread: [
    'In which situations does this go well?',
    'In which does it go less well?',
  ],
  comments: ['Which comment surprised you?', 'Which would you act on first?'],
} as const;

export interface GuidedReading {
  readonly strengths: readonly GuideItem[];
  readonly lowest: readonly GuideItem[];
  /** False where the report holds no released self rating: there is then no gap to show. */
  readonly hasSelf: boolean;
  readonly gaps: readonly GuideGap[];
  readonly spread: readonly GuideSpread[];
  readonly comments: readonly GuideComments[];
  /** The groups that are not shown. Nothing else is known of them. */
  readonly withheld: readonly AnonymousGroupType[];
  readonly questions: typeof REFLECTION;
}

/** The most of each list. */
export const GUIDE_LIMITS = { highlights: 3, gaps: 3, spread: 2 } as const;

/** The most goals and questions of a plan, and the most characters of each. */
export const PLAN_LIMITS = { goals: 3, questions: 4, characters: 280 } as const;

const OTHERS: readonly OtherGroupType[] = ['MANAGER', 'PEER', 'DIRECT_REPORT'];
const ANONYMOUS: readonly AnonymousGroupType[] = ['PEER', 'DIRECT_REPORT'];

const isMainRating = (
  question: RateeReportDetail['questions'][number],
): question is RatingQuestionResults =>
  question.type === 'RATING' && question.isOnMainScale;

function released(
  question: RatingQuestionResults,
  group: RaterGroupType,
): ReleasedRating | null {
  const cell = question.cells.find(
    ({ raterGroupType }) => raterGroupType === group,
  );
  return cell && cell.outcome === 'RELEASED' ? cell : null;
}

/** A figure with the report's own number of decimal places. */
function shown(average: number, places: number): string {
  return average.toFixed(places);
}

function highlightsOf(report: RateeReportDetail): {
  readonly strengths: readonly GuideItem[];
  readonly lowest: readonly GuideItem[];
} {
  // Always the questions themselves. The report's own highlights name
  // sections, and the reader has those on the page already.
  const rated = report.questions
    .filter(isMainRating)
    .flatMap((question, order) =>
      question.others
        ? [{ question, order, average: question.others.average }]
        : [],
    );
  const most =
    rated.length >= GUIDE_LIMITS.highlights * 2
      ? GUIDE_LIMITS.highlights
      : Math.floor(rated.length / 2);
  const itemOf = ({ question }: (typeof rated)[number]): GuideItem => ({
    key: question.id,
    title: question.title,
    figure: question.others?.basis.shown ?? '',
  });
  const descending = [...rated].sort(
    (a, b) => b.average - a.average || a.order - b.order,
  );
  // The same order read from its other end, so no question is at both. A
  // question rated the same as one of the highest is not called lowest:
  // where all are rated alike there is no lowest to name.
  const strongest = descending.slice(0, most);
  const floor = Math.min(...strongest.map(({ average }) => average));
  const ascending = [...descending]
    .reverse()
    .filter(({ average }) => average < floor);
  return {
    strengths: strongest.map(itemOf),
    lowest: ascending.slice(0, most).map(itemOf),
  };
}

function gapsOf(report: RateeReportDetail, places: number): GuideGap[] {
  const found = report.questions.filter(isMainRating).flatMap((question, order) => {
    const self = released(question, 'SELF');
    if (!self) {
      return [];
    }
    return OTHERS.flatMap((group) => {
      const other = released(question, group);
      const difference = other ? self.average - other.average : 0;
      if (!other || Math.abs(difference) < question.scale.step) {
        return [];
      }
      return [
        {
          order,
          size: Math.abs(difference),
          gap: {
            questionId: question.id,
            title: question.title,
            group,
            direction: (difference > 0 ? 'HIGHER' : 'LOWER') as GapDirection,
            self: shown(self.average, places),
            other: shown(other.average, places),
          },
        },
      ];
    });
  });
  return found
    .sort((a, b) => b.size - a.size || a.order - b.order)
    .slice(0, GUIDE_LIMITS.gaps)
    .map(({ gap }) => gap);
}

function spreadOf(report: RateeReportDetail): GuideSpread[] {
  const found = report.questions
    .filter((question) => question.type === 'RATING')
    .flatMap((question, order) =>
      ANONYMOUS.flatMap((group) => {
        const cell = released(question, group);
        const values = (cell?.distribution ?? [])
          .filter(({ count }) => count > 0)
          .map(({ value }) => value);
        if (values.length === 0) {
          return [];
        }
        const lowest = Math.min(...values);
        const highest = Math.max(...values);
        const { min, max } = question.scale;
        if (highest - lowest < (max - min) / 2) {
          return [];
        }
        return [
          {
            order,
            width: (highest - lowest) / (max - min),
            spread: {
              questionId: question.id,
              title: question.title,
              group,
              lowest,
              highest,
            },
          },
        ];
      }),
    );
  return found
    .sort((a, b) => b.width - a.width || a.order - b.order)
    .slice(0, GUIDE_LIMITS.spread)
    .map(({ spread }) => spread);
}

export function guidedReading(report: RateeReportDetail): GuidedReading {
  const places = report.template.display.decimalPlaces;
  const hasSelf = report.questions.some(
    (question) => isMainRating(question) && released(question, 'SELF') !== null,
  );
  return {
    ...highlightsOf(report),
    hasSelf,
    gaps: hasSelf ? gapsOf(report, places) : [],
    spread: spreadOf(report),
    comments: report.questions.flatMap((question) => {
      if (question.type !== 'TEXT') {
        return [];
      }
      const groups = question.cells
        .filter((cell) => cell.outcome === 'RELEASED')
        .map(({ raterGroupType }) => raterGroupType);
      return groups.length > 0
        ? [{ questionId: question.id, title: question.title, groups }]
        : [];
    }),
    withheld: report.groups.flatMap((group) =>
      group.outcome === 'WITHHELD' ? [group.raterGroupType] : [],
    ),
    questions: REFLECTION,
  };
}

/** What a person typed into the plan: goals, and questions for their manager. */
export interface Plan {
  readonly goals: readonly string[];
  readonly questions: readonly string[];
}

const cut = (items: readonly string[], most: number): string[] =>
  items
    .map((item) => item.trim().slice(0, PLAN_LIMITS.characters))
    .filter((item) => item !== '')
    .slice(0, most);

/**
 * The plan as text to copy or print: the cycle's name, the date, and what
 * the person typed. It holds no figure and no comment of the report.
 */
export function planText(cycleName: string, date: string, plan: Plan): string {
  const goals = cut(plan.goals, PLAN_LIMITS.goals);
  const questions = cut(plan.questions, PLAN_LIMITS.questions);
  const numbered = (items: readonly string[]): string[] =>
    items.map((item, at) => `${at + 1}. ${item}`);
  return [
    `My plan, ${cycleName}`,
    date,
    '',
    'Goals',
    ...numbered(goals),
    '',
    'Questions for my manager',
    ...numbered(questions),
  ].join('\n');
}
