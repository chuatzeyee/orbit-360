import type {
  AnonymousGroupWithheld,
  CombinedFigures,
  DecimalPlaces,
  FigureRowView,
  GroupFigureView,
  HeadBlockView,
  QuestionId,
  QuestionResults,
  RatingQuestionResults,
  ReportBlock,
  ReportBlockView,
  ReportChip,
  ReportGroup,
  ReportLayout,
  ReportPartView,
  ReportRatee,
  SummaryBlockView,
  SummaryDifference,
} from '@orbit360/contract';
import type { ShapeSection } from '../../results/survey-shape';
import type { BoundTemplate } from '../bound-template';
import { bandedRow, type RowBands } from './layout-bands';
import {
  byRaterGroupRows,
  competencyRowsOf,
  mapKeyOfRow,
} from './layout-map-rows';
import { bandSetForMap, competenciesOf } from './layout-membership';
import { NO_QUESTION_IN_BLOCK } from './layout-block-words';
import {
  commentGroups,
  commentQuestions,
  filteredQuestions,
} from './layout-filters';
import {
  absentOthersView,
  competencyRow,
  groupView,
  othersView,
  overallRow,
  questionRow,
  shareTextOf,
  textOfUnits,
  unitsOf,
  type RowSettings,
} from './layout-figures';
import { highlightsOf, type RatedItem } from './layout-highlights';
import {
  allQuestionsLabel,
  CHIP_LABELS,
  differenceWords,
  highlightsNote,
  neededWords,
  noGapSentence,
  nothingToShow,
  overallSentences,
  templateLine,
  withheldExplanation,
  withheldHeading,
} from './layout-words';
import {
  byOthersFigure,
  selfAndOthersOf,
  strengthsAndAreasOf,
  textOf,
} from './layout-more-blocks';
import { checkLayoutBuilt, LayoutSettingNotBuilt } from './options-built';
import {
  anonymityAccountLines,
  reportWordsOf,
  type ReportWords,
} from './layout-labels';
import { bandLegendOf } from './layout-legend';
import {
  commentCountsOf,
  commentsLeftOut,
  commentsShownBy,
} from './layout-comments';
import { groupedQuestions } from './layout-grouped-questions';
import { partChips, partsOf } from './layout-parts';

/**
 * A report's layout under its template (): the template's blocks in
 * order, each with its figures as the text to show and its sentences, a
 * block marked *left out when empty* left out. Under the standard template
 * it says what today's client works out for itself.
 *
 * Whether a block is left out is decided only from released cells and the
 * survey version, never from a withheld cell: every input here
 * is a released result or a marker.
 */

/** What a layout is made from: the report's own released results. */
export interface LayoutSources {
  readonly ratee: Pick<ReportRatee, 'displayName'>;
  readonly groups: readonly ReportGroup[];
  readonly questions: readonly QuestionResults[];
  readonly combined: CombinedFigures | null;
  /** The survey version's sections, for a block limited to chosen sections. */
  readonly sections?: readonly ShapeSection[];
}

/** What every block of one report is laid out with. */
export interface LayoutContext {
  readonly sources: LayoutSources;
  readonly template: BoundTemplate;
  readonly places: DecimalPlaces;
  readonly rating: readonly RatingQuestionResults[];
  readonly rows: RowSettings;
  /** The template's words for self, the groups and others. */
  readonly words: ReportWords;
}

/** A block's view without the head's chips, or `null` where it is left out. */
type Laid = Exclude<ReportBlockView, HeadBlockView> | null;

const releasedComments = (questions: readonly QuestionResults[]): number =>
  questions.reduce(
    (total, question) =>
      question.type !== 'TEXT'
        ? total
        : total +
          question.cells.reduce(
            (cells, cell) =>
              cell.outcome === 'RELEASED' ? cells + cell.answerCount : cells,
            0,
          ),
    0,
  );

/** The self-rating over every main-scale question, as shown; `null` where the cycle does not use self. */
function selfOverall(context: LayoutContext): GroupFigureView | null {
  const { groups, combined } = context.sources;
  const self = groups.find((group) => group.raterGroupType === 'SELF');
  if (!self) {
    return null;
  }
  const figure = combined?.overall.groups.find(
    (candidate) => candidate.raterGroupType === 'SELF',
  );
  return figure
    ? groupView(
        figure,
        context.rating.filter(context.rows.inOverall),
        context.rows,
      )
    : { raterGroupType: 'SELF', outcome: 'NO_ANSWER' };
}

/** The difference between others and self on the figures as shown, in words. */
function differenceOf(
  others: string | null,
  self: GroupFigureView | null,
  places: DecimalPlaces,
  words: ReportWords,
): SummaryDifference | null {
  if (others === null || self?.outcome !== 'RELEASED') {
    return null;
  }
  const othersAbove = unitsOf(others, places) - unitsOf(self.text, places);
  return {
    text: textOfUnits(Math.abs(othersAbove), places),
    direction:
      othersAbove === 0 ? null : othersAbove > 0 ? 'SELF_BELOW' : 'SELF_ABOVE',
    words: differenceWords(othersAbove, words),
  };
}

/** Today's summary row. */
function summaryOf(
  block: Extract<ReportBlock, { kind: 'SUMMARY' }>,
  context: LayoutContext,
): SummaryBlockView {
  const { groups, questions, combined } = context.sources;
  const othersFigure = combined?.overall.others ?? null;
  const others = othersView(othersFigure, context.rows.absent);
  const shownOthers = others.outcome === 'RELEASED' ? others.text : null;
  const self = selfOverall(context);
  const scale = combined?.mainScale ?? null;
  const span = scale ? scale.max - scale.min : 0;
  return {
    kind: 'SUMMARY',
    title: block.title,
    beside: block.beside,
    scale,
    others,
    othersOnScale:
      shownOthers === null || scale === null
        ? null
        : span > 0
          ? (Number(shownOthers) - scale.min) / span
          : 0,
    self,
    difference: differenceOf(shownOthers, self, context.places, context.words),
    groupsShown: groups.filter((group) => group.outcome === 'SHOWN').length,
    groupsUsed: groups.length,
    responses: groups.reduce(
      (total, group) =>
        group.outcome === 'SHOWN' ? total + group.responseCount : total,
      0,
    ),
    commentCount: releasedComments(questions),
    sentences: overallSentences(
      combined?.overall ?? null,
      groups,
      self?.outcome === 'RELEASED' ? self.text : null,
      context.words,
    ),
  };
}

/** The categories with a shown others' figure, in their defined order, for the highlights. */
function ratedCategories(context: LayoutContext): RatedItem[] {
  const { combined } = context.sources;
  return (combined?.categories ?? []).flatMap((figures): RatedItem[] => {
    if (figures.questionCount === 0 || figures.others === null) {
      return [];
    }
    const row = competencyRow(figures, context.rating, context.rows);
    const self = row.groups.find((group) => group.raterGroupType === 'SELF');
    return [
      {
        itemKind: 'COMPETENCY',
        key: row.key,
        name: row.name,
        others: figures.others.basis.shown,
        self: self?.outcome === 'RELEASED' ? self.text : null,
      },
    ];
  });
}

type BlockOf<K extends ReportBlock['kind']> = Extract<ReportBlock, { kind: K }>;

function withheldNoticeOf(
  block: BlockOf<'WITHHELD_NOTICE'>,
  context: LayoutContext,
): Laid {
  const withheld = context.sources.groups.filter(
    (group): group is AnonymousGroupWithheld => group.outcome === 'WITHHELD',
  );
  return withheld.length === 0
    ? null
    : {
        kind: 'WITHHELD_NOTICE',
        title: null,
        beside: block.beside,
        groups: withheld,
        heading: withheldHeading(withheld, context.words),
        explanation: withheldExplanation(withheld, context.words),
        needed: neededWords(withheld),
      };
}

function highlightsBlockOf(
  block: BlockOf<'HIGHLIGHTS'>,
  context: LayoutContext,
): Laid {
  const { gap } = context.template.definition;
  const items = highlightsOf(ratedCategories(context), {
    gap,
    places: context.places,
    plural: 'categories',
    words: context.words,
  });
  if (items.length === 0) {
    return null;
  }
  const anyGap = items.some(
    (item) => item.kind === 'HIDDEN_STRENGTH' || item.kind === 'BLIND_SPOT',
  );
  const selfRated = selfOverall(context)?.outcome === 'RELEASED';
  return {
    kind: 'HIGHLIGHTS',
    title: block.title,
    beside: block.beside,
    items,
    note: highlightsNote(gap.threshold, context.places, context.words),
    noGap:
      selfRated && !anyGap
        ? noGapSentence(gap.threshold, context.places, context.words)
        : null,
  };
}

function byCompetencyOf(
  block: BlockOf<'BY_COMPETENCY'>,
  context: LayoutContext,
): Laid {
  const rows = competencyRowsOf(context);
  return rows === null
    ? null
    : {
        kind: 'BY_COMPETENCY',
        title: block.title,
        beside: block.beside,
        order: block.order,
        rows:
          block.order === 'BY_OTHERS_FIGURE'
            ? byOthersFigure(rows, context)
            : rows,
      };
}

function byRaterGroupOf(
  block: BlockOf<'BY_RATER_GROUP'>,
  context: LayoutContext,
): Laid {
  const { combined } = context.sources;
  const rows = byRaterGroupRows(block, context);
  if (rows === null || combined === null) {
    return null;
  }
  // Every row here is on the main scale: maps, competencies, their questions and all main-scale questions.
  const banded = withBands(
    block.showing === 'FIGURES' ? null : block.bandSchemeKey,
    context,
    () => true,
  );
  return {
    kind: 'BY_RATER_GROUP',
    title: block.title,
    beside: block.beside,
    level: block.level,
    showing: block.showing,
    rows: rows.map(banded),
    total: banded(
      overallRow(
        combined.overall,
        allQuestionsLabel(combined.overall.questionCount),
        context.rating,
        context.rows,
      ),
    ),
  };
}

/**
 * Places a block's rows in the bands of its scheme, each
 * row in the set the scheme gives its map, or
 * leaves them as they are where it names none.
 */
function withBands(
  schemeKey: string | null,
  context: LayoutContext,
  onMainScale: (row: FigureRowView) => boolean,
): (row: FigureRowView) => FigureRowView {
  if (schemeKey === null) {
    return (row) => row;
  }
  const { definition } = context.template;
  return (row) => {
    const bands: RowBands = {
      set: bandSetForMap(definition, schemeKey, mapKeyOfRow(row, context)),
      places: context.places,
    };
    return bandedRow(row, bands, onMainScale);
  };
}

function spreadOf(block: BlockOf<'SPREAD'>, context: LayoutContext): Laid {
  const { combined } = context.sources;
  const others = combined?.overall.others;
  return combined && others
    ? {
        kind: 'SPREAD',
        title: block.title,
        beside: block.beside,
        values: combined.overall.spread.map(({ value, count, share }) => ({
          value,
          count,
          share,
          shareText: shareTextOf(count, others.ratingCount),
        })),
      }
    : null;
}

function questionByQuestionOf(
  block: BlockOf<'QUESTION_BY_QUESTION'>,
  context: LayoutContext,
): Laid {
  const shown = filteredQuestions(
    context.sources.questions,
    block.filter,
    context.sources.sections,
  );
  const mainScale = new Set(
    context.rating
      .filter((question) => question.isOnMainScale)
      .map(({ id }) => id as string),
  );
  const banded = withBands(
    block.showBand ? block.bandSchemeKey : null,
    context,
    // A competency row's figures are on the main scale; a question's only if its scale is.
    (row) => row.itemKind !== 'QUESTION' || mainScale.has(row.key),
  );
  const grouped = block.filter.competencyQuestionsByMap
    ? groupedQuestions(shown, context)
    : null;
  const questionIds = grouped
    ? (grouped.questionIds as QuestionId[])
    : shown.map(({ id }) => id);
  return {
    kind: 'QUESTION_BY_QUESTION',
    title: block.title,
    beside: block.beside,
    questionIds,
    showDistributions: block.showDistributions,
    showOthersFigure: block.showOthersFigure,
    showBand: block.showBand,
    showGroupFigures: block.showGroupFigures,
    grouped: grouped !== null,
    rows: grouped
      ? grouped.rows.map(banded)
      : shown
          .filter(
            (question): question is RatingQuestionResults =>
              question.type === 'RATING',
          )
          .map((question) => banded(questionRow(question, context.rows))),
    note: questionIds.length === 0 ? NO_QUESTION_IN_BLOCK : null,
  };
}

function commentsOf(block: BlockOf<'COMMENTS'>, context: LayoutContext): Laid {
  const { groups, questions } = context.sources;
  const questionIds = commentQuestions(questions, block);
  return questionIds.length === 0
    ? null
    : {
        kind: 'COMMENTS',
        title: block.title,
        beside: block.beside,
        questionIds,
        groups: commentGroups(groups, block),
        // The report says nothing about comments that say nothing left out; the file's About sheet does.
        leftOut: commentsLeftOut(groups, block, context.words),
      };
}

/** The Who responded block: who answered, and the comment counts where the block asks for them. */
function whoRespondedOf(
  block: BlockOf<'WHO_RESPONDED'>,
  context: LayoutContext,
): Laid {
  return {
    kind: 'WHO_RESPONDED',
    title: block.title,
    beside: block.beside,
    commentCounts: block.commentCounts
      ? commentCountsOf(
          context.sources.groups,
          context.sources.questions,
          commentsShownBy(
            context.sources.groups,
            context.sources.questions,
            context.template.definition.blocks,
          ),
        )
      : null,
    commentLabel: block.commentCounts ? block.commentLabel : null,
  };
}

/** The Anonymity account block: one line per rater group on how it was treated. */
function anonymityAccountOf(
  block: BlockOf<'ANONYMITY_ACCOUNT'>,
  context: LayoutContext,
): Laid {
  return {
    kind: 'ANONYMITY_ACCOUNT',
    title: block.title,
    beside: block.beside,
    lines: anonymityAccountLines(context.sources.groups, context.words),
  };
}

/** One block of the template, laid out for this report, or `null` where it is left out. */
function blockOf(
  block: Exclude<ReportBlock, { kind: 'HEAD' }>,
  context: LayoutContext,
): Laid {
  switch (block.kind) {
    case 'SUMMARY':
      return summaryOf(block, context);
    case 'WITHHELD_NOTICE':
      return withheldNoticeOf(block, context);
    case 'HIGHLIGHTS':
      return highlightsBlockOf(block, context);
    case 'WHO_RESPONDED':
      return whoRespondedOf(block, context);
    case 'ANONYMITY_ACCOUNT':
      return anonymityAccountOf(block, context);
    case 'BY_COMPETENCY':
      return byCompetencyOf(block, context);
    case 'BY_RATER_GROUP':
      return byRaterGroupOf(block, context);
    case 'SPREAD':
      return spreadOf(block, context);
    case 'QUESTION_BY_QUESTION':
      return questionByQuestionOf(block, context);
    case 'COMMENTS':
      return commentsOf(block, context);
    case 'STRENGTHS_AND_AREAS':
      return strengthsAndAreasOf(block, context);
    case 'SELF_AND_OTHERS':
      return selfAndOthersOf(block, context);
    case 'TEXT':
      return textOf(block);
    case 'BAND_LEGEND':
      return bandLegendOf(
        block,
        context.template.definition,
        context.places,
        context.sources.combined?.mainScale ?? null,
      );
    default:
      return notBuilt(block);
  }
}

/** The kinds not laid out here. `checkLayoutBuilt` refuses them first; one that reached here would fail by name, never vanish from the report. */
type NotBuiltKind = Exclude<
  ReportBlock['kind'],
  | 'HEAD'
  | 'SUMMARY'
  | 'WITHHELD_NOTICE'
  | 'HIGHLIGHTS'
  | 'WHO_RESPONDED'
  | 'ANONYMITY_ACCOUNT'
  | 'BY_COMPETENCY'
  | 'BY_RATER_GROUP'
  | 'SPREAD'
  | 'QUESTION_BY_QUESTION'
  | 'COMMENTS'
  | 'STRENGTHS_AND_AREAS'
  | 'SELF_AND_OTHERS'
  | 'TEXT'
  | 'BAND_LEGEND'
>;

function notBuilt(block: BlockOf<NotBuiltKind>): never {
  throw new LayoutSettingNotBuilt(block.kind);
}

/** The head, first, with a chip for each present block that has one, in order. */
function headOf(
  blocks: readonly Exclude<ReportBlockView, HeadBlockView>[],
  context: LayoutContext,
  withChips: boolean,
  parts: readonly ReportPartView[] = [],
): HeadBlockView {
  const blockChips = (): ReportChip[] =>
    blocks.flatMap((block, index): ReportChip[] => {
      const label = CHIP_LABELS[block.kind];
      return label ? [{ label, blockIndex: index + 1 }] : [];
    });
  // under parts, the chips name the parts in place of the blocks.
  const chips = !withChips
    ? []
    : parts.length > 0
      ? partChips(parts)
      : blockChips();
  return {
    kind: 'HEAD',
    title: null,
    beside: false,
    chips,
    templateLine: templateLine(context.template.applied),
  };
}

/** No rater group, self included, is shown. */
const showsNothing = (groups: readonly ReportGroup[]): boolean =>
  groups.every((group) => group.outcome !== 'SHOWN');

/** How the rows of one report are worked out and named, read from its template and the survey version. */
function rowSettingsOf(
  definition: BoundTemplate['definition'],
  rating: readonly RatingQuestionResults[],
  groups: readonly ReportGroup[],
): RowSettings {
  const competencies = competenciesOf(definition, rating);
  const own = definition.scoring.competencies !== null;
  const inCompetency = new Set(
    competencies.flatMap(({ questionIds }) => questionIds),
  );
  return {
    places: definition.display.decimalPlaces,
    absent: absentOthersView(groups, definition.scoring.othersGroups),
    rollUp: definition.scoring.withinCompetency,
    competencies,
    maps: definition.maps,
    shortLabels: new Map(
      definition.shortLabels.map(({ questionId, label }) => [
        questionId as string,
        label,
      ]),
    ),
    inOverall: (question) =>
      question.isOnMainScale && (!own || inCompetency.has(question.id)),
  };
}

/** What every block of one report is laid out with, read from its released results and its template. */
export function layoutContextOf(
  sources: LayoutSources,
  template: BoundTemplate,
): LayoutContext {
  const { definition } = template;
  const places = definition.display.decimalPlaces;
  const rating = sources.questions.filter(
    (question): question is RatingQuestionResults => question.type === 'RATING',
  );
  return {
    sources,
    template,
    places,
    rating,
    rows: rowSettingsOf(definition, rating, sources.groups),
    words: reportWordsOf(definition.labels),
  };
}

export function layoutBlocks(
  sources: LayoutSources,
  template: BoundTemplate,
): ReportLayout {
  const { definition } = template;
  checkLayoutBuilt(definition);
  const context = layoutContextOf(sources, template);
  const rest = definition.blocks.filter(
    (block): block is Exclude<ReportBlock, { kind: 'HEAD' }> =>
      block.kind !== 'HEAD',
  );

  if (showsNothing(sources.groups)) {
    // One statement in place of every block but who responded and
    // the account of anonymity, under every template.
    const standing = rest
      .filter(
        (block) =>
          block.kind === 'WHO_RESPONDED' || block.kind === 'ANONYMITY_ACCOUNT',
      )
      .map((block) => blockOf(block, context))
      .filter((view): view is Exclude<Laid, null> => view !== null);
    return {
      blocks: [headOf(standing, context, false), ...standing],
      parts: [],
      nothingToShow: nothingToShow(sources.ratee.displayName),
    };
  }

  // Each present block with its index in the template (the head is 0), for the parts.
  const placed = definition.blocks.flatMap((block, definitionIndex) => {
    if (block.kind === 'HEAD') return [];
    const view = blockOf(block, context);
    return view === null ? [] : [{ view, definitionIndex }];
  });
  const present = placed.map(({ view }) => view);
  const parts = partsOf(
    definition.parts,
    placed.map(({ definitionIndex }) => definitionIndex),
  );
  return {
    blocks: [headOf(present, context, true, parts), ...present],
    parts,
    nothingToShow: null,
  };
}
