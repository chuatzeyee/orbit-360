// What the Instrument composition of a report draws, as pure functions of the report
// and the layout the server sends. Every figure is the text the layout sends; the
// unrounded averages only place the marks. Nothing here finds a gap
// or a highlight of its own.
import type {
  ByRaterGroupBlockView,
  CombinedFigures,
  FigureRowView,
  FigureSet,
  HighlightKind,
  HighlightsBlockView,
  RateeReportDetail,
  RaterGroupType,
  RatingQuestionResults,
  ReportGroup,
  SummaryBlockView,
  WhoRespondedBlockView,
} from '@orbit360/contract';
import type { TickTone } from '../../../shared/ui';
import { scaleWords } from './format-figure';
import type {
  InstrumentDotRow,
  InstrumentMark,
} from './instrument-dot-plot.component';
import { groupText, othersText, questionRows } from './layout-find';
import { offScaleSentence, responded } from './report-sentences';
import { GROUP_NAME } from './stand-ins/group-words';

/** The label of each kind of highlight, as the Luminous cards name them. */
export const HIGHLIGHT_LABEL: Readonly<Record<HighlightKind, string>> = {
  HIGHEST: 'Top strength',
  LOWEST: 'Development area',
  HIDDEN_STRENGTH: 'Hidden strength',
  BLIND_SPOT: 'Blind spot',
};

/** The band each highlight belongs to, which colours its edge in the card composition. */
export const HIGHLIGHT_BAND: Readonly<Record<HighlightKind, string>> = {
  HIGHEST: 'strength',
  LOWEST: 'develop',
  HIDDEN_STRENGTH: 'hidden',
  BLIND_SPOT: 'blind',
};

const TONE: Readonly<Record<RaterGroupType, TickTone>> = {
  SELF: 'self',
  MANAGER: 'manager',
  PEER: 'peer',
  DIRECT_REPORT: 'report',
};

// ─── The figures row ────────────────────────────────────────────────────────

/** One figure of the row under the head: its label, the figure, its unit and the lines beneath. */
export interface SummaryFigure {
  readonly label: string;
  /** The figure as sent; empty where there is none to show, and never a zero in its place. */
  readonly value: string;
  readonly unit: string;
  /** What stands in the figure's place where there is none. */
  readonly empty: string;
  readonly notes: readonly string[];
}

const capitalised = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** Rating questions on another scale than the main one, each in its own sentence. */
function offScale(report: RateeReportDetail): readonly string[] {
  const rows = questionRows(report.layout);
  return report.questions
    .filter(
      (question): question is RatingQuestionResults =>
        question.type === 'RATING' && !question.isOnMainScale,
    )
    .map((question) =>
      offScaleSentence(question, othersText(rows.get(question.id))),
    )
    .filter(Boolean);
}

function differenceNote({ difference }: SummaryBlockView): readonly string[] {
  if (!difference) {
    return [];
  }
  return difference.direction === null
    ? [difference.words]
    : [`${capitalised(difference.words)} by ${difference.text}`];
}

function groupsNote(
  block: SummaryBlockView,
  groups: readonly ReportGroup[],
): string {
  if (groups.some((group) => group.outcome === 'WITHHELD')) {
    return 'See the note below';
  }
  const unanswered = groups
    .filter((group) => group.outcome === 'NO_RESPONSE')
    .map((group) => GROUP_NAME[group.raterGroupType]);
  if (unanswered.length) {
    return `No answers from: ${unanswered.join(', ')}`;
  }
  return block.groupsShown < block.groupsUsed ? '' : 'Every group shown';
}

/** The four figures of the `SUMMARY` block, each the text the server sends. */
export function summaryFigures(
  block: SummaryBlockView,
  report: RateeReportDetail,
): readonly SummaryFigure[] {
  const unit = block.scale ? scaleWords(block.scale) : '';
  const comments = block.commentCount;
  return [
    {
      label: 'Overall, others',
      value: block.others.outcome === 'RELEASED' ? block.others.text : '',
      unit,
      empty: 'No figure',
      notes: [block.sentences.join(' '), ...offScale(report)].filter(Boolean),
    },
    {
      label: 'Self-rating',
      value: block.self?.outcome === 'RELEASED' ? block.self.text : '',
      unit,
      empty: 'No self-rating',
      notes: differenceNote(block),
    },
    {
      label: 'Responses',
      value: String(block.responses),
      unit: 'counted',
      empty: '',
      notes: [
        comments
          ? `${comments} written ${comments === 1 ? 'comment' : 'comments'}`
          : 'From the groups shown',
      ],
    },
    {
      label: 'Groups shown',
      value: String(block.groupsShown),
      unit: `of ${block.groupsUsed}`,
      empty: '',
      notes: [groupsNote(block, report.groups)].filter(Boolean),
    },
  ];
}

/** The ticks round the gauge beside the overall figure, and round the dial of responses. */
export const FACE_TICKS = 40;

/** The gauge beside the overall figure: a face of ticks, filled as far round as the figure sits. */
export interface SummaryDial {
  readonly ticks: number;
  readonly on: number;
}

/**
 * The gauge of the card composition, drawn only where the server sends where the figure
 * sits on its scale, from 0 at the lowest value to 1 at the highest (the client places
 * nothing on a scale of its own).
 */
export function summaryDial(block: SummaryBlockView): SummaryDial | null {
  if (block.othersOnScale === null) {
    return null;
  }
  const at = Math.min(1, Math.max(0, block.othersOnScale));
  return { ticks: FACE_TICKS, on: Math.round(at * FACE_TICKS) };
}

// ─── Who responded ──────────────────────────────────────────────────────────

/** One group's line: its name, who responded, and the ticks of its responses where they can be counted. */
export interface RespondedLine {
  readonly type: RaterGroupType;
  readonly name: string;
  readonly detail: string;
  readonly tone: TickTone;
  /** The responses of a shown group, one tick each; `null` draws no ticks, and never a number. */
  readonly count: number | null;
  /** "Comments 2", under the template's label, where the block sends it. */
  readonly comments: string;
}

export function respondedLines(
  report: RateeReportDetail,
  block: WhoRespondedBlockView | null,
): readonly RespondedLine[] {
  const label = block?.commentLabel ?? '';
  return report.groups.map((group) => {
    const count = block?.commentCounts?.find(
      (entry) => entry.raterGroupType === group.raterGroupType,
    )?.count;
    return {
      type: group.raterGroupType,
      tone: TONE[group.raterGroupType],
      count: group.outcome === 'SHOWN' ? group.responseCount : null,
      comments: count === undefined ? '' : `${label} ${count}`.trim(),
      ...responded(group),
    };
  });
}

/** One group's share of the dial under "Who responded". */
export interface RespondedShare {
  readonly n: number;
  readonly done: number;
  readonly tone: TickTone;
}

/**
 * The dial under the groups: a face of ticks shared out among the shown groups in
 * proportion to their responses counted, each group's share in its tone, every tick
 * filled. A group not shown adds nothing, and its count is never drawn.
 */
export function respondedDial(
  lines: readonly RespondedLine[],
): readonly RespondedShare[] {
  const counted = lines.filter(
    (line): line is RespondedLine & { count: number } =>
      line.count !== null && line.count > 0,
  );
  const total = counted.reduce((sum, line) => sum + line.count, 0);
  if (!total) {
    return [];
  }
  return counted.map((line) => {
    const n = Math.max(1, Math.round((FACE_TICKS * line.count) / total));
    return { n, done: n, tone: line.tone };
  });
}

/** "7 responses counted": the responses of the shown groups, for the panel's line. */
export function responsesCounted(groups: readonly ReportGroup[]): string {
  const total = groups.reduce(
    (sum, group) =>
      group.outcome === 'SHOWN' ? sum + group.responseCount : sum,
    0,
  );
  if (!total) {
    return '';
  }
  return total === 1 ? 'One response counted' : `${total} responses counted`;
}

// ─── The dot plot ───────────────────────────────────────────────────────────

const MARK_GROUP: Readonly<Record<InstrumentMark, RaterGroupType>> = {
  self: 'SELF',
  manager: 'MANAGER',
  peers: 'PEER',
  reports: 'DIRECT_REPORT',
};

/** Each group's figure as the layout's row sends it, for the table beside the drawing. */
function markTexts(sent: FigureRowView): InstrumentDotRow['texts'] {
  return Object.fromEntries(
    (Object.entries(MARK_GROUP) as [InstrumentMark, RaterGroupType][]).flatMap(
      ([mark, type]) => {
        const text = groupText(sent.groups, type);
        return text === null ? [] : [[mark, text]];
      },
    ),
  );
}

/** The unrounded average of one group in a set, where the layout's row has its text. */
function markOf(
  set: FigureSet,
  sent: FigureRowView,
  type: RaterGroupType,
): number | null {
  const figure = set.groups.find((group) => group.raterGroupType === type);
  return figure?.outcome === 'RELEASED' && groupText(sent.groups, type) !== null
    ? figure.average
    : null;
}

function dotRow(
  set: FigureSet,
  sent: FigureRowView,
  flags: ReadonlyMap<string, string>,
  strong = false,
): InstrumentDotRow {
  const text = othersText(sent);
  return {
    label: sent.name,
    others: set.others && text !== null ? set.others.average : null,
    othersText: text ?? '',
    self: markOf(set, sent, MARK_GROUP.self),
    manager: markOf(set, sent, MARK_GROUP.manager),
    peers: markOf(set, sent, MARK_GROUP.peers),
    reports: markOf(set, sent, MARK_GROUP.reports),
    texts: markTexts(sent),
    flag: flags.get(sent.key) ?? '',
    strong,
  };
}

/**
 * The rows of the dot plot: one for each category of the standard template that has a
 * figure on the main scale, then all questions together, each group's mark at its
 * unrounded average and the others' figure as the layout's text. A category's flag is
 * the highlight the server sends for it, a gap each way, and nothing the client finds.
 */
export function dotRows(
  block: ByRaterGroupBlockView,
  combined: CombinedFigures,
  highlights: HighlightsBlockView | null,
): readonly InstrumentDotRow[] {
  const sent = new Map(block.rows.map((entry) => [entry.key, entry]));
  const flags = new Map(
    (highlights?.items ?? [])
      .filter(
        (item) => item.kind === 'HIDDEN_STRENGTH' || item.kind === 'BLIND_SPOT',
      )
      .map((item) => [item.key, HIGHLIGHT_LABEL[item.kind]]),
  );
  return [
    ...combined.categories.flatMap((category) => {
      const entry = sent.get(category.category);
      return category.questionCount > 0 && entry
        ? [dotRow(category, entry, flags)]
        : [];
    }),
    dotRow(combined.overall, block.total, flags, true),
  ];
}
