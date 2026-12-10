// Test support only: the layout the server sends for a report under the standard
// template (the API's `rpt/report/template/layout-blocks.ts`), so that
// every fixture carries the blocks, figures as text and sentences of the real reply.
// Nothing in the web client that draws a report imports this file.
import { roundHalfUp, STANDARD_APPLIED_TEMPLATE } from '@orbit360/contract';
import type {
  AnonymousGroupWithheld,
  CategoryFigures,
  CombinedFigures,
  CombinedFigureView,
  FigureNoRating,
  FigureNotShown,
  FigureRowView,
  GroupFigure,
  GroupFigureView,
  HeadBlockView,
  HighlightView,
  OthersAverage,
  QuestionResults,
  RatingCell,
  RatingQuestionResults,
  ReportBlockView,
  ReportGroup,
  ReportLayout,
  ReportRatee,
  SummaryBlockView,
} from '@orbit360/contract';
import {
  allQuestionsLabel,
  CHIP_LABELS,
  differenceWords,
  neededWords,
  nothingToShow,
  numberWord,
  overallSentences,
  withheldExplanation,
  withheldHeading,
} from './standard-layout-words';
import { anonymityAccount } from '../report-sentences';
import { MANAGER_IS_NAMED } from '../stand-ins/anonymity-words';

/** What a layout is made from: the report's own released results. */
export interface LayoutSources {
  readonly ratee: Pick<ReportRatee, 'displayName'>;
  readonly groups: readonly ReportGroup[];
  readonly questions: readonly QuestionResults[];
  readonly combined: CombinedFigures | null;
}

type Body = Exclude<ReportBlockView, HeadBlockView>;

const PLACES = 1;
const GAP_UNITS = 10;

const unitsOf = (shown: string): number => Number(shown.replace('.', ''));
const textOfUnits = (units: number): string =>
  roundHalfUp(units, 10 ** PLACES, PLACES);

function tallyOf(
  cells: readonly RatingCell[],
  type: RatingCell['raterGroupType'],
): { readonly sum: number; readonly count: number } {
  return cells
    .flatMap((cell) =>
      cell.raterGroupType === type && cell.outcome === 'RELEASED'
        ? cell.distribution
        : [],
    )
    .reduce(
      (total, { value, count }) => ({
        sum: total.sum + value * count,
        count: total.count + count,
      }),
      { sum: 0, count: 0 },
    );
}

function groupView(
  figure: GroupFigure | RatingCell,
  cells: readonly RatingCell[],
): GroupFigureView {
  if (figure.outcome !== 'RELEASED') {
    return figure;
  }
  const { sum, count } = tallyOf(cells, figure.raterGroupType);
  return {
    raterGroupType: figure.raterGroupType,
    outcome: 'RELEASED',
    text: roundHalfUp(sum, count, PLACES),
    band: null,
    ratingCount: count,
  };
}

interface Context {
  readonly sources: LayoutSources;
  readonly rating: readonly RatingQuestionResults[];
  readonly absent: FigureNotShown | FigureNoRating;
}

const othersView = (
  others: OthersAverage | null,
  context: Context,
): CombinedFigureView =>
  others === null
    ? context.absent
    : { outcome: 'RELEASED', text: others.basis.shown, band: null };

const cellsOf = (questions: readonly RatingQuestionResults[]) =>
  questions.flatMap(({ cells }) => cells);

function competencyRow(
  figures: CategoryFigures,
  context: Context,
): FigureRowView {
  const cells = cellsOf(
    context.rating.filter(
      (question) =>
        question.isOnMainScale && question.category === figures.category,
    ),
  );
  return {
    itemKind: 'COMPETENCY',
    key: figures.category,
    name: figures.category,
    questionCount: figures.questionCount,
    others: othersView(figures.others, context),
    groups: figures.groups.map((figure) => groupView(figure, cells)),
    children: [],
  };
}

function overallRow(
  combined: CombinedFigures,
  context: Context,
): FigureRowView {
  const cells = cellsOf(
    context.rating.filter((question) => question.isOnMainScale),
  );
  return {
    itemKind: 'OVERALL',
    key: 'OVERALL',
    name: allQuestionsLabel(combined.overall.questionCount),
    questionCount: combined.overall.questionCount,
    others: othersView(combined.overall.others, context),
    groups: combined.overall.groups.map((figure) => groupView(figure, cells)),
    children: [],
  };
}

const questionRow = (
  question: RatingQuestionResults,
  context: Context,
): FigureRowView => ({
  itemKind: 'QUESTION',
  key: question.id,
  name: question.title,
  questionCount: 1,
  others: othersView(question.others, context),
  groups: question.cells.map((cell) => groupView(cell, question.cells)),
  children: [],
});

function summaryOf(context: Context): SummaryBlockView {
  const { groups, questions, combined } = context.sources;
  const others = othersView(combined?.overall.others ?? null, context);
  const shown = others.outcome === 'RELEASED' ? others.text : null;
  const selfFigure = combined?.overall.groups.find(
    (figure) => figure.raterGroupType === 'SELF',
  );
  const usesSelf = groups.some((group) => group.raterGroupType === 'SELF');
  const self: GroupFigureView | null = !usesSelf
    ? null
    : selfFigure
      ? groupView(
          selfFigure,
          cellsOf(context.rating.filter((question) => question.isOnMainScale)),
        )
      : { raterGroupType: 'SELF', outcome: 'NO_ANSWER' };
  const selfText = self?.outcome === 'RELEASED' ? self.text : null;
  const scale = combined?.mainScale ?? null;
  const span = scale ? scale.max - scale.min : 0;
  const above =
    shown !== null && selfText !== null
      ? unitsOf(shown) - unitsOf(selfText)
      : null;
  return {
    kind: 'SUMMARY',
    title: 'Summary',
    beside: false,
    scale,
    others,
    othersOnScale:
      shown === null || scale === null
        ? null
        : span > 0
          ? (Number(shown) - scale.min) / span
          : 0,
    self,
    difference:
      above === null
        ? null
        : {
            text: textOfUnits(Math.abs(above)),
            direction:
              above === 0 ? null : above > 0 ? 'SELF_BELOW' : 'SELF_ABOVE',
            words: differenceWords(above),
          },
    groupsShown: groups.filter((group) => group.outcome === 'SHOWN').length,
    groupsUsed: groups.length,
    responses: groups.reduce(
      (total, group) =>
        group.outcome === 'SHOWN' ? total + group.responseCount : total,
      0,
    ),
    commentCount: questions.reduce(
      (total, question) =>
        question.type !== 'TEXT'
          ? total
          : question.cells.reduce(
              (sum, cell) =>
                cell.outcome === 'RELEASED' ? sum + cell.answerCount : sum,
              total,
            ),
      0,
    ),
    sentences: overallSentences(combined?.overall ?? null, groups, selfText),
  };
}

interface Rated {
  readonly row: FigureRowView;
  readonly others: string;
  readonly self: string | null;
}

function widest(items: readonly Rated[], sign: 1 | -1): Rated | null {
  return items.reduce<{ best: Rated | null; gap: number }>(
    (found, item) => {
      if (item.self === null) {
        return found;
      }
      const gap = sign * (unitsOf(item.others) - unitsOf(item.self));
      return gap >= GAP_UNITS && (found.best === null || gap > found.gap)
        ? { best: item, gap }
        : found;
    },
    { best: null, gap: 0 },
  ).best;
}

function highlightsOf(context: Context): readonly HighlightView[] {
  const rated = (context.sources.combined?.categories ?? []).flatMap(
    (figures): Rated[] => {
      if (figures.questionCount === 0 || figures.others === null) {
        return [];
      }
      const row = competencyRow(figures, context);
      const self = row.groups.find((group) => group.raterGroupType === 'SELF');
      return [
        {
          row,
          others: figures.others.basis.shown,
          self: self?.outcome === 'RELEASED' ? self.text : null,
        },
      ];
    },
  );
  const view = (
    kind: HighlightView['kind'],
    { row }: Rated,
    sentence: string,
  ): HighlightView => ({
    kind,
    itemKind: 'COMPETENCY',
    key: row.key,
    name: row.name,
    sentence,
  });
  const ordered = [...rated].sort(
    (a, b) => unitsOf(b.others) - unitsOf(a.others),
  );
  const [top, bottom] = [ordered[0], ordered[ordered.length - 1]];
  const count = numberWord(rated.length);
  const hidden = widest(rated, 1);
  const blind = widest(rated, -1);
  return [
    ...(rated.length > 1 && unitsOf(top.others) > unitsOf(bottom.others)
      ? [
          view(
            'HIGHEST',
            top,
            `Others average ${top.others}, the highest of ${count} categories.`,
          ),
          view(
            'LOWEST',
            bottom,
            `Others average ${bottom.others}, the lowest of ${count} categories.`,
          ),
        ]
      : []),
    ...(hidden
      ? [
          view(
            'HIDDEN_STRENGTH',
            hidden,
            `Others ${hidden.others}, self ${hidden.self}. Others rate it higher.`,
          ),
        ]
      : []),
    ...(blind
      ? [
          view(
            'BLIND_SPOT',
            blind,
            `Self ${blind.self}, others ${blind.others}. Others rate it lower.`,
          ),
        ]
      : []),
  ];
}

function bodyOf(context: Context): readonly (Body | null)[] {
  const { groups, questions, combined } = context.sources;
  const withheld = groups.filter(
    (group): group is AnonymousGroupWithheld => group.outcome === 'WITHHELD',
  );
  const highlights = highlightsOf(context);
  const summary = summaryOf(context);
  const anyGap = highlights.some(
    (item) => item.kind === 'HIDDEN_STRENGTH' || item.kind === 'BLIND_SPOT',
  );
  const rows = combined?.categories.map((figures) =>
    competencyRow(figures, context),
  );
  const text = questions.filter((question) => question.type === 'TEXT');
  return [
    summary,
    withheld.length === 0
      ? null
      : {
          kind: 'WITHHELD_NOTICE',
          title: null,
          beside: false,
          groups: withheld,
          heading: withheldHeading(withheld),
          explanation: withheldExplanation(withheld),
          needed: neededWords(withheld),
        },
    highlights.length === 0
      ? null
      : {
          kind: 'HIGHLIGHTS',
          title: 'Highlights',
          beside: true,
          items: highlights,
          note: 'Categories where self and others differ by 1.0 or more.',
          noGap:
            summary.self?.outcome === 'RELEASED' && !anyGap
              ? 'No gap of 1.0 or more between self and others.'
              : null,
        },
    whoResponded,
    combined && rows
      ? {
          kind: 'BY_COMPETENCY',
          title: 'By category',
          beside: false,
          order: 'AS_DEFINED',
          rows,
        }
      : null,
    combined && rows
      ? {
          kind: 'BY_RATER_GROUP',
          title: 'By rater group',
          beside: true,
          level: 'COMPETENCIES',
          showing: 'FIGURES',
          rows,
          total: overallRow(combined, context),
        }
      : null,
    spreadOf(combined),
    {
      kind: 'QUESTION_BY_QUESTION',
      title: 'Question by question',
      beside: false,
      questionIds: questions.map(({ id }) => id),
      showDistributions: false,
      showOthersFigure: true,
      showBand: false,
      showGroupFigures: true,
      grouped: false,
      rows: context.rating.map((question) => questionRow(question, context)),
      note: null,
    },
    text.length === 0
      ? null
      : {
          kind: 'COMMENTS',
          title: 'Comments',
          beside: false,
          questionIds: text.map(({ id }) => id),
          groups: groups.map(({ raterGroupType }) => raterGroupType),
          leftOut: null,
        },
    anonymityAccountOf(groups),
  ];
}

const whoResponded: Body = {
  kind: 'WHO_RESPONDED',
  title: 'Who responded',
  beside: false,
  commentCounts: null,
  commentLabel: null,
};

/** The account in the client's own sentences, which the server's must equal under the standard. */
const anonymityAccountOf = (groups: readonly ReportGroup[]): Body => ({
  kind: 'ANONYMITY_ACCOUNT',
  title: 'How anonymity works in this report',
  beside: false,
  lines: anonymityAccount(groups).map((sentence) => ({
    sentence,
    identified: sentence === MANAGER_IS_NAMED,
  })),
});

function spreadOf(combined: CombinedFigures | null): Body | null {
  const others = combined?.overall.others;
  return combined && others
    ? {
        kind: 'SPREAD',
        title: 'Spread of ratings',
        beside: false,
        values: combined.overall.spread.map(({ value, count, share }) => ({
          value,
          count,
          share,
          shareText: `${roundHalfUp(count * 100, others.ratingCount, 0)}%`,
        })),
      }
    : null;
}

function headOf(blocks: readonly Body[], withChips: boolean): HeadBlockView {
  return {
    kind: 'HEAD',
    title: null,
    beside: false,
    chips: withChips
      ? blocks.flatMap((block, index) => {
          const label = CHIP_LABELS[block.kind];
          return label ? [{ label, blockIndex: index + 1 }] : [];
        })
      : [],
    templateLine: `Built with ${STANDARD_APPLIED_TEMPLATE.name}, version ${STANDARD_APPLIED_TEMPLATE.versionNumber}`,
  };
}

/** The standard template's layout of a report, as the server lays it out. */
export function standardLayoutOf(sources: LayoutSources): ReportLayout {
  const anonymous = sources.groups.some(
    ({ raterGroupType }) =>
      raterGroupType === 'PEER' || raterGroupType === 'DIRECT_REPORT',
  );
  const context: Context = {
    sources,
    rating: sources.questions.filter(
      (question): question is RatingQuestionResults =>
        question.type === 'RATING',
    ),
    absent: anonymous ? { outcome: 'WITHHELD' } : { outcome: 'NO_ANSWER' },
  };
  if (sources.groups.every((group) => group.outcome !== 'SHOWN')) {
    const standing = [whoResponded, anonymityAccountOf(sources.groups)];
    return {
      blocks: [headOf(standing, false), ...standing],
      parts: [],
      nothingToShow: nothingToShow(sources.ratee.displayName),
    };
  }
  const present = bodyOf(context).filter(
    (block): block is Body => block !== null,
  );
  return {
    blocks: [headOf(present, true), ...present],
    parts: [],
    nothingToShow: null,
  };
}
