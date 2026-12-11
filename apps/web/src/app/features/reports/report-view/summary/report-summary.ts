// The summary of a report: what the report page shows before the whole report is
// opened. A pure function of the report as the server sends it. Every figure is the
// text the server made from released cells; nothing here rounds, compares or adds up,
// and a group that is not shown has no count to read.
import type {
  CombinedFigureView,
  GroupFigureView,
  RateeReportDetail,
  RaterGroupType,
  ReportGroup,
  SummaryDifference,
} from '@orbit360/contract';
import { groupLabel } from '../blocks/group-label';
import { blockOf } from '../layout-find';
import {
  NOT_SHOWN,
  noResponse,
  notShownReason,
} from '../stand-ins/anonymity-words';

/** A figure of the summary: the server's text, or one of the two stand-ins, which have no place for a figure. */
export type SummaryFigure =
  | { readonly kind: 'SHOWN'; readonly text: string }
  | { readonly kind: 'NOT_SHOWN' }
  | { readonly kind: 'NO_RATING' };

/** The colour family of a rater group, as the tokens name it. */
export type GroupTone = 'self' | 'manager' | 'peer' | 'report';

export interface SummaryOverall {
  readonly title: string;
  readonly others: SummaryFigure;
  /** "out of 5": the highest value of the scale, beside a figure that is shown. */
  readonly outOf: string | null;
  /** Where the figure sits on its scale, 0 to 1, to draw the gauge; `null` where there is no figure. */
  readonly onScale: number | null;
  /** `null` where the cycle does not use self. */
  readonly self: {
    readonly label: string;
    readonly figure: SummaryFigure;
  } | null;
  /** The difference between self and others: its size as the server shows it, beside the server's words. */
  readonly difference: string | null;
  /** What the figure covers and leaves out, word for word. */
  readonly sentences: readonly string[];
}

export interface SummarySection {
  readonly key: string;
  readonly name: string;
  readonly figure: SummaryFigure;
  /** The length of the bar, 0 to 1; `null` where no figure is shown, so no bar is drawn. */
  readonly share: number | null;
}

export interface SummaryGroup {
  readonly type: RaterGroupType;
  readonly tone: GroupTone;
  readonly label: string;
  readonly state: 'SHOWN' | 'NOT_SHOWN' | 'NO_RESPONSE';
  /** "4 responses", "1 response, Farah Irwin", "Not shown" or "No response". Never a number for a group that is not shown. */
  readonly detail: string;
  /** The one sentence of why, for a group that is not shown or did not respond. */
  readonly reason: string | null;
}

export interface SummaryHighlight {
  readonly name: string;
  readonly sentence: string;
}

export interface ReportSummary {
  /** The statement that stands in place of every figure where nothing can be shown. */
  readonly nothingToShow: string | null;
  readonly overall: SummaryOverall | null;
  readonly sections: {
    readonly title: string;
    readonly rows: readonly SummarySection[];
  } | null;
  readonly groups: readonly SummaryGroup[];
  /** "7 responses, 3 of 4 groups shown, 2 comments": the shown groups only. */
  readonly counted: string | null;
  readonly strengths: readonly SummaryHighlight[];
  readonly areas: readonly SummaryHighlight[];
}

export const SUMMARY_WORDS = {
  overall: 'How others rated',
  sections: 'By section',
  who: 'Who responded',
  strengths: 'Strengths',
  areas: 'Areas to grow',
  strength: 'Strength',
  area: 'Area to grow',
  highlights: 'Strengths and areas to grow',
  difference: 'Difference',
  noRating: 'No rating',
  noResponse: 'No response',
  notShown: NOT_SHOWN,
  nothing: 'Nothing to show yet',
} as const;

const TONE: Readonly<Record<RaterGroupType, GroupTone>> = {
  SELF: 'self',
  MANAGER: 'manager',
  PEER: 'peer',
  DIRECT_REPORT: 'report',
};

function figureOf(figure: CombinedFigureView | GroupFigureView): SummaryFigure {
  switch (figure.outcome) {
    case 'RELEASED':
      return { kind: 'SHOWN', text: figure.text };
    case 'WITHHELD':
      return { kind: 'NOT_SHOWN' };
    case 'NO_ANSWER':
      return { kind: 'NO_RATING' };
  }
}

const counted = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

function groupOf(report: RateeReportDetail, group: ReportGroup): SummaryGroup {
  const type = group.raterGroupType;
  const base = {
    type,
    tone: TONE[type],
    label: groupLabel(report.template.labels, type),
  };
  if (group.outcome === 'WITHHELD') {
    return {
      ...base,
      state: 'NOT_SHOWN',
      detail: SUMMARY_WORDS.notShown,
      reason: notShownReason(group.raterGroupType, group.reason, group.minimum),
    };
  }
  if (group.outcome === 'NO_RESPONSE') {
    return {
      ...base,
      state: 'NO_RESPONSE',
      detail: SUMMARY_WORDS.noResponse,
      reason: noResponse(group.raterGroupType),
    };
  }
  const responses = counted(group.responseCount, 'response', 'responses');
  return {
    ...base,
    state: 'SHOWN',
    detail:
      type === 'MANAGER' && 'rater' in group
        ? `${responses}, ${group.rater.displayName}`
        : responses,
    reason: null,
  };
}

/** "0.3 others lower", or the server's words alone where the two figures as shown are equal. */
function differenceOf(difference: SummaryDifference | null): string | null {
  if (!difference) {
    return null;
  }
  return difference.direction === null
    ? difference.words
    : `${difference.text} ${difference.words}`;
}

/** A place on the scale, held between its two ends. */
const between = (value: number): number => Math.min(1, Math.max(0, value));

export function reportSummary(report: RateeReportDetail): ReportSummary {
  const { layout, combined } = report;
  const summary = blockOf(layout, 'SUMMARY');
  const byCompetency = blockOf(layout, 'BY_COMPETENCY');
  const highlights = blockOf(layout, 'HIGHLIGHTS')?.items ?? [];

  const scale = combined?.mainScale ?? null;
  const shareOf = (key: string): number | null => {
    const average = combined?.categories.find(
      (category) => category.category === key,
    )?.others?.average;
    return scale && average != null && scale.max > scale.min
      ? between((average - scale.min) / (scale.max - scale.min))
      : null;
  };

  const overall = summary
    ? {
        title: SUMMARY_WORDS.overall,
        others: figureOf(summary.others),
        outOf:
          summary.others.outcome === 'RELEASED' && summary.scale
            ? `out of ${summary.scale.max}`
            : null,
        onScale:
          summary.others.outcome === 'RELEASED' ? summary.othersOnScale : null,
        self: summary.self
          ? {
              label: groupLabel(report.template.labels, 'SELF'),
              figure: figureOf(summary.self),
            }
          : null,
        difference: differenceOf(summary.difference),
        // The first says what the figure covers. Those after it repeat the self-rating and the groups
        // left out, which the card and the list of who responded already show.
        sentences: summary.sentences.slice(0, 1),
      }
    : null;

  // A section that asks for no rating has no figure, shown or withheld: it is not a row.
  const unrated = new Set(
    (combined?.categories ?? [])
      .filter((category) => category.questionCount === 0)
      .map((category) => category.category),
  );
  const rows = (byCompetency?.rows ?? [])
    .filter((row) => !unrated.has(row.key))
    .map((row) => {
      const figure = figureOf(row.others);
      return {
        key: row.key,
        name: row.name,
        figure,
        share: figure.kind === 'SHOWN' ? shareOf(row.key) : null,
      };
    });

  return {
    nothingToShow: layout.nothingToShow,
    overall,
    sections:
      byCompetency && rows.length > 0
        ? { title: SUMMARY_WORDS.sections, rows }
        : null,
    groups: report.groups.map((group) => groupOf(report, group)),
    counted: summary
      ? [
          counted(summary.responses, 'response', 'responses'),
          `${summary.groupsShown} of ${summary.groupsUsed} groups shown`,
          counted(summary.commentCount, 'comment', 'comments'),
        ].join(', ')
      : null,
    strengths: highlights
      .filter((item) => item.kind === 'HIGHEST')
      .map(({ name, sentence }) => ({ name, sentence })),
    areas: highlights
      .filter((item) => item.kind === 'LOWEST')
      .map(({ name, sentence }) => ({ name, sentence })),
  };
}
