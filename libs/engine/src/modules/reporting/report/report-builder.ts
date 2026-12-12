import type {
  ChoiceCell,
  CommentCell,
  IsoDateTime,
  MultipleChoiceQuestion,
  PersonRef,
  QuestionResults,
  RateeReportDetail,
  RatingCell,
  RatingQuestion,
  ReportCycle,
  ReportGroup,
  ReportRatee,
  SurveyQuestion,
  TextQuestion,
} from '@orbit360/contract';
import { commentsSayingNothingOf } from '@orbit360/contract';
import type { CheckedGroup } from '../results/settings-check';
import { sameScale, type SurveyShape } from '../results/survey-shape';
import { designCommentsShown } from '../../report-design/resolve/comments-shown';
import { resolveDesign } from '../../report-design/resolve/resolve-design';
import { STANDARD_BOUND_TEMPLATE, type BoundTemplate } from './bound-template';
import type { StoredCell, StoredGroup, StoredResults } from './stored-results';
import { applyCellRules, markerFor } from './template/apply-cell-rules';
import { commentsKept } from './template/comments-kept';
import { layoutBlocks } from './template/layout-blocks';
import { commentsSent, commentsShownBy } from './template/layout-comments';
import { cellRulesOf, figureSettingsOf } from './template/options-built';
import { scoreFigures, scoreQuestion } from './template/score-figures';

/** The head of a report: the facts about the cycle and the ratee that do not come from results. */
export interface ReportHead {
  readonly cycle: ReportCycle;
  readonly ratee: ReportRatee;
  readonly resultsComputedAt: IsoDateTime;
  readonly resultsReleased: boolean;
  readonly recordedManager: PersonRef | null;
}

/** Everything a report is built from. There is no reader among it. */
export interface ReportSources {
  readonly head: ReportHead;
  /** The rater groups the cycle uses, in the fixed order, each anonymous one with the cycle's own minimum. */
  readonly settings: readonly CheckedGroup[];
  readonly shape: SurveyShape;
  readonly results: StoredResults;
}

/**
 * A stored result that cannot be right: a row that should exist and does
 * not, or one that breaks the rule it was written under. The request ends as
 * `INTERNAL_ERROR`; the message names the place and never the content.
 */
export class StoredResultFault extends Error {
  constructor(what: string) {
    super(`The stored results cannot be read: ${what}.`);
    this.name = 'StoredResultFault';
  }
}

/** What a report says of an anonymous rater group, kept to its minimum. */
function anonymousGroupOf(
  setting: Extract<CheckedGroup, { readonly minimum: number }>,
  stored: StoredGroup,
): ReportGroup {
  const group = setting.raterGroupType;
  const { minimum } = setting;
  if (stored.outcome === 'WITHHELD') {
    return {
      raterGroupType: setting.raterGroupType,
      outcome: 'WITHHELD',
      reason: 'TOO_FEW_RESPONSES',
      minimum,
    };
  }
  // The rule was applied when the row was written. A row that breaks it is
  // a fault, and nothing of it is sent.
  if (
    stored.outcome !== 'SHOWN' ||
    stored.responseCount === null ||
    stored.responseCount < minimum ||
    stored.attributedRater !== null
  ) {
    throw new StoredResultFault(`the row of result_groups for ${group}`);
  }
  return {
    raterGroupType: setting.raterGroupType,
    outcome: 'SHOWN',
    responseCount: stored.responseCount,
    minimum,
  };
}

/** What a report says of one rater group the cycle uses. */
function groupOf(
  setting: CheckedGroup,
  stored: StoredGroup | undefined,
): ReportGroup {
  const group = setting.raterGroupType;
  if (!stored) {
    throw new StoredResultFault(`no row of result_groups for ${group}`);
  }
  if ('minimum' in setting) {
    return anonymousGroupOf(setting, stored);
  }
  if (stored.outcome === 'NO_RESPONSE') {
    return { raterGroupType: setting.raterGroupType, outcome: 'NO_RESPONSE' };
  }
  if (
    stored.outcome !== 'SHOWN' ||
    stored.responseCount === null ||
    stored.attributedRater === null
  ) {
    throw new StoredResultFault(`the row of result_groups for ${group}`);
  }
  return {
    raterGroupType: setting.raterGroupType,
    outcome: 'SHOWN',
    responseCount: stored.responseCount,
    rater: {
      id: stored.attributedRater.id,
      displayName: stored.attributedRater.displayName,
    },
  };
}

/**
 * The stored row behind a cell that is released, or `null` where a marker
 * stands in its place: the group is not shown, the question is withheld, or
 * an identified rater left it unanswered.
 */
function releasedRow(
  question: SurveyQuestion,
  group: ReportGroup,
  cells: readonly StoredCell[],
): (StoredCell & { readonly answerCount: number }) | null {
  if (group.outcome !== 'SHOWN') {
    return null;
  }
  const where = `question ${question.id} and ${group.raterGroupType}`;
  const row = cells.find(
    (cell) =>
      cell.questionId === question.id &&
      cell.raterGroupType === group.raterGroupType,
  );
  if (!row) {
    throw new StoredResultFault(`no row of aggregated_results for ${where}`);
  }
  if (row.withheld || row.answerCount === null || row.answerCount === 0) {
    return null;
  }
  if ('minimum' in group && row.answerCount < group.minimum) {
    throw new StoredResultFault(`the row of aggregated_results for ${where}`);
  }
  return { ...row, answerCount: row.answerCount };
}

function ratingCell(
  question: RatingQuestion,
  group: ReportGroup,
  cells: readonly StoredCell[],
): RatingCell {
  const row = releasedRow(question, group, cells);
  if (!row) {
    return markerFor(group);
  }
  if (row.mean === null || row.ratingCounts === null) {
    throw new StoredResultFault(
      `the rating of question ${question.id} and ${group.raterGroupType}`,
    );
  }
  return {
    raterGroupType: group.raterGroupType,
    outcome: 'RELEASED',
    answerCount: row.answerCount,
    average: row.mean,
    distribution: row.ratingCounts.map(({ value, count }) => ({
      value,
      count,
    })),
  };
}

function choiceCell(
  question: MultipleChoiceQuestion,
  group: ReportGroup,
  cells: readonly StoredCell[],
): ChoiceCell {
  const row = releasedRow(question, group, cells);
  if (!row) {
    return markerFor(group);
  }
  const offered = question.options.map((option) => option.id);
  if (
    row.optionCounts === null ||
    row.optionCounts.some(({ optionId }) => !offered.includes(optionId))
  ) {
    throw new StoredResultFault(
      `the choices of question ${question.id} and ${group.raterGroupType}`,
    );
  }
  return {
    raterGroupType: group.raterGroupType,
    outcome: 'RELEASED',
    answerCount: row.answerCount,
    optionCounts: row.optionCounts.map(({ optionId, count }) => ({
      optionId,
      count,
    })),
  };
}

function commentCell(
  question: TextQuestion,
  group: ReportGroup,
  cells: readonly StoredCell[],
): CommentCell {
  const row = releasedRow(question, group, cells);
  if (!row) {
    return markerFor(group);
  }
  if (row.comments === null) {
    throw new StoredResultFault(
      `the comments of question ${question.id} and ${group.raterGroupType}`,
    );
  }
  return {
    raterGroupType: group.raterGroupType,
    outcome: 'RELEASED',
    answerCount: row.answerCount,
    // In the order the results hold them: neither sorted nor shuffled here.
    comments: [...row.comments],
  };
}

function ratingQuestion(
  question: RatingQuestion,
  groups: readonly ReportGroup[],
  shape: SurveyShape,
  cells: readonly StoredCell[],
): QuestionResults {
  return {
    id: question.id,
    title: question.title,
    text: question.text,
    category: question.category,
    type: 'RATING',
    scale: {
      min: question.scale.min,
      max: question.scale.max,
      step: question.scale.step,
      minLabel: question.scale.minLabel ?? null,
      maxLabel: question.scale.maxLabel ?? null,
    },
    isOnMainScale:
      shape.mainScale !== null && sameScale(question.scale, shape.mainScale),
    // Worked out below, once the template's cell rules are applied.
    others: null,
    cells: groups.map((group) => ratingCell(question, group, cells)),
  };
}

/** One question of the survey with its released cells, before the template's rules. */
function releasedQuestion(
  question: SurveyQuestion,
  groups: readonly ReportGroup[],
  shape: SurveyShape,
  cells: readonly StoredCell[],
): QuestionResults {
  switch (question.type) {
    case 'RATING':
      return ratingQuestion(question, groups, shape, cells);
    case 'MCQ':
      return {
        id: question.id,
        title: question.title,
        text: question.text,
        category: question.category,
        type: 'MCQ',
        allowsMultiple: question.allowsMultiple,
        options: question.options.map(({ id, text }) => ({ id, text })),
        cells: groups.map((group) => choiceCell(question, group, cells)),
      };
    case 'TEXT':
      return {
        id: question.id,
        title: question.title,
        text: question.text,
        category: question.category,
        type: 'TEXT',
        cells: groups.map((group) => commentCell(question, group, cells)),
      };
  }
}

/** The rater groups the cycle uses, each read from its stored row. */
function groupsOf(
  settings: readonly CheckedGroup[],
  stored: StoredResults,
): ReportGroup[] {
  return settings.map((setting) =>
    groupOf(
      setting,
      stored.groups.find(
        (row) => row.raterGroupType === setting.raterGroupType,
      ),
    ),
  );
}

/** Each rating question with its figures worked out under the template's settings. */
function scoredQuestions(
  kept: readonly QuestionResults[],
  groups: readonly ReportGroup[],
  figureSettings: ReturnType<typeof figureSettingsOf>,
): QuestionResults[] {
  return kept.map(
    (question): QuestionResults =>
      question.type === 'RATING'
        ? {
            ...question,
            others: scoreQuestion(question.cells, groups, figureSettings),
          }
        : question,
  );
}

/**
 * The template's cell rules, then its figures, then its
 * layout, all from the released cells of this same report. Comments that
 * say nothing are left out here, after every minimum, when the
 * template says so; nothing after this step sees them.
 */
function templated(
  released: readonly QuestionResults[],
  groups: readonly ReportGroup[],
  shape: SurveyShape,
  definition: BoundTemplate['definition'],
) {
  const figureSettings = figureSettingsOf(definition);
  const applied = applyCellRules(
    { questions: released, groups },
    cellRulesOf(definition),
  );
  const questions = scoredQuestions(
    commentsKept(applied.questions, commentsSayingNothingOf(definition)),
    applied.groups,
    figureSettings,
  );
  const combined = scoreFigures(
    {
      questions,
      groups: applied.groups,
      categories: shape.categories,
      mainScale: shape.mainScale,
    },
    figureSettings,
  );
  return { applied, questions, combined };
}

/** The fields of a report that come from its head, written field by field. */
function headFields(
  head: ReportHead,
): Pick<
  RateeReportDetail,
  | 'cycle'
  | 'ratee'
  | 'resultsComputedAt'
  | 'resultsReleased'
  | 'recordedManager'
> {
  return {
    cycle: {
      id: head.cycle.id,
      name: head.cycle.name,
      closedAt: head.cycle.closedAt,
    },
    ratee: {
      id: head.ratee.id,
      displayName: head.ratee.displayName,
      jobTitle: head.ratee.jobTitle,
      unit: head.ratee.unit,
      unitLevel: head.ratee.unitLevel,
    },
    resultsComputedAt: head.resultsComputedAt,
    resultsReleased: head.resultsReleased,
    recordedManager: head.recordedManager && {
      id: head.recordedManager.id,
      displayName: head.recordedManager.displayName,
    },
  };
}

/**
 * The one way a ratee's report is made: a pure function from
 * the stored results, the frozen survey version and the facts of the head to
 * the contract's `RateeReportDetail`, written field by field. It never
 * sees an answer, and it does not know who asks, which is what makes the
 * report the same for every reader.
 *
 * Every combined figure is worked out from the released cells of this same
 * report. A withheld result is a marker with
 * its kind of reason and the group's minimum, and nothing more.
 *
 * Under report templates the report is built with the template version the
 * cycle is bound to: its cell rules, its way of working out figures and its
 * layout, applied here on the server and nowhere else. A caller that names
 * no version builds with the standard template, which every cycle is bound
 * to until an administrator chooses otherwise.
 */
export function buildReport(
  sources: ReportSources,
  template: BoundTemplate = STANDARD_BOUND_TEMPLATE,
): RateeReportDetail {
  const { head, settings, shape } = sources;
  const { definition } = template;
  const stored = sources.results;
  const groups = groupsOf(settings, stored);

  const released = shape.questions.map((question) =>
    releasedQuestion(question, groups, shape, stored.cells),
  );
  const { applied, questions, combined } = templated(
    released,
    groups,
    shape,
    definition,
  );

  const report = {
    ...headFields(head),
    groups: applied.groups,
    combined,
    // Only the comments the template shows are sent: a design's own where
    // the template is a design.
    questions: commentsSent(
      questions,
      template.designed
        ? designCommentsShown(template.design, applied.groups, questions)
        : commentsShownBy(applied.groups, questions, definition.blocks),
    ),
    template: template.applied,
  };
  return {
    ...report,
    // The pages, worked out from the report as it is sent and nothing else.
    design: resolveDesign(template.design, report),
    layout: layoutBlocks(
      {
        ratee: head.ratee,
        groups: applied.groups,
        questions,
        combined,
        sections: shape.sections,
      },
      template,
    ),
  };
}
