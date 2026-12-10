import type {
  ChangedQuestion,
  DefinitionProblem,
  QuestionId,
  RaterGroupType,
  ReportBlock,
  ReportTemplateDefinition,
  SurveyDefinition,
  SurveyQuestion,
} from '@orbit360/contract';
import { sameScale } from '../../reporting/results/survey-shape';
import {
  bandFitProblems,
  gapFitProblems,
  mainScaleProblems,
  questionsOf,
  reversedAndNotApplicableProblems,
} from './fit-scales';
import { groupName, problem } from './problems';

/**
 * Fit: whether a
 * definition can be used with a survey version, the cycle's at binding and
 * preview, the latest at publication. Every reason it does not is returned,
 * each with its path and in plain words, so that a refused binding lists
 * them all. And the questions a definition names that changed between the
 * version it was checked against and the cycle's, for the administrator to
 * confirm.
 *
 * Groups: a group chosen for others, or weighted, must be one the cycle uses,
 * a weight for a group it does not use being refused rather than ignored.
 * Others of all three groups is the standard's setting, not a choice (it is
 * what `OTHERS_GROUPS_CHOSEN` is not; agreed it with a group with no
 * figure left out), so it fits a cycle that uses fewer of them.
 */

export interface FitTarget {
  /** The survey version checked against: the cycle's, or the latest at publication. */
  readonly survey: SurveyDefinition;
  /** The version the template was checked against when published; `null` where it is `survey` itself. */
  readonly checkedAgainst: SurveyDefinition | null;
  /** The rater groups the cycle uses; `null` where no cycle is in view, as at publication. */
  readonly groupsInUse: readonly RaterGroupType[] | null;
}

const OTHER_GROUPS = 3;

/** Every reason the definition does not fit the target; empty when it fits. */
export function fitProblems(
  definition: ReportTemplateDefinition,
  target: FitTarget,
): readonly DefinitionProblem[] {
  return [
    ...mainScaleProblems(definition, target),
    ...definition.blocks.flatMap((b, i) =>
      blockFitProblems(b, i, target.survey),
    ),
    ...reversedAndNotApplicableProblems(definition, target),
    ...shortLabelProblems(definition, target.survey),
    ...bandFitProblems(definition, target),
    ...gapFitProblems(definition, target),
    ...groupProblems(definition, target.groupsInUse),
  ];
}

// ─── Sections, categories and questions blocks name ─────────────────────────

function blockFitProblems(
  b: ReportBlock,
  index: number,
  survey: SurveyDefinition,
): readonly DefinitionProblem[] {
  const at = `blocks.${index}`;
  if (b.kind === 'QUESTION_BY_QUESTION') {
    const sections = survey.sections.map((s) => s.id);
    const categories = new Set(
      survey.sections.flatMap((s) => s.questions.map((q) => q.category)),
    );
    return [
      ...(b.filter.sectionIds ?? []).flatMap((id, k) =>
        sections.includes(id)
          ? []
          : [
              problem(
                `${at}.filter.sectionIds.${k}`,
                `"${b.title}" names a section that is not in the survey version.`,
              ),
            ],
      ),
      ...(b.filter.categories ?? []).flatMap((category, k) =>
        categories.has(category)
          ? []
          : [
              problem(
                `${at}.filter.categories.${k}`,
                `"${b.title}" names the category "${category}", which is not in the survey version.`,
              ),
            ],
      ),
    ];
  }
  if (b.kind === 'COMMENTS') {
    const questions = questionsOf(survey);
    return (b.questionIds ?? []).flatMap((id, k) =>
      questions.get(id)?.type === 'TEXT'
        ? []
        : [
            problem(
              `${at}.questionIds.${k}`,
              `"${b.title}" names a question that is not a text question of the survey version.`,
            ),
          ],
    );
  }
  return [];
}

function shortLabelProblems(
  d: ReportTemplateDefinition,
  survey: SurveyDefinition,
): readonly DefinitionProblem[] {
  const questions = questionsOf(survey);
  return d.shortLabels.flatMap(({ questionId, label }, i) =>
    questions.has(questionId)
      ? []
      : [
          problem(
            `shortLabels.${i}.questionId`,
            `The short label "${label}" is for a question that is not in the survey version.`,
          ),
        ],
  );
}

// ─── Groups the cycle uses ──────────────────────────────────────────────────

function groupProblems(
  d: ReportTemplateDefinition,
  groupsInUse: readonly RaterGroupType[] | null,
): readonly DefinitionProblem[] {
  if (groupsInUse === null) return [];
  const { othersGroups, groupWeights } = d.scoring;
  const chosen = othersGroups.length < OTHER_GROUPS;
  const unused = (group: RaterGroupType) => !groupsInUse.includes(group);
  return [
    ...othersGroups.flatMap((group, i) =>
      chosen && unused(group)
        ? [
            problem(
              `scoring.othersGroups.${i}`,
              `${groupName(group)} is one of the groups of others, but the cycle does not use it.`,
            ),
          ]
        : [],
    ),
    ...(groupWeights ?? []).flatMap((w, i) =>
      unused(w.raterGroupType)
        ? [
            problem(
              `scoring.groupWeights.${i}.raterGroupType`,
              `${groupName(w.raterGroupType)} has a weight, but the cycle does not use it.`,
            ),
          ]
        : [],
    ),
  ];
}

// ─── Questions changed between two survey versions ─────────────

/**
 * The questions the definition names whose wording, type or scale differ
 * between `before` (the version it was checked against) and `after` (the
 * cycle's), in `after`'s order, once each, with their title in `after`. A
 * question `after` does not hold is fit's to refuse, not listed here.
 */
export function changedQuestions(
  definition: ReportTemplateDefinition,
  before: SurveyDefinition,
  after: SurveyDefinition,
): readonly ChangedQuestion[] {
  const named = namedQuestionIds(definition);
  const earlier = questionsOf(before);
  return [...questionsOf(after).values()]
    .filter((q) => named.has(q.id))
    .filter((q) => {
      const was = earlier.get(q.id);
      return was !== undefined && differs(was, q);
    })
    .map((q) => ({ questionId: q.id, title: q.title }));
}

/** Every question a definition names, wherever it names it. */
function namedQuestionIds(
  d: ReportTemplateDefinition,
): ReadonlySet<QuestionId> {
  const s = d.scoring;
  return new Set<QuestionId>([
    ...(s.competencies ?? []).flatMap((c) =>
      c.questions.map((q) => q.questionId),
    ),
    ...s.reversedQuestionIds,
    ...s.notApplicable.map((n) => n.questionId),
    ...d.shortLabels.map((l) => l.questionId),
    ...d.blocks.flatMap((b) =>
      b.kind === 'COMMENTS' ? (b.questionIds ?? []) : [],
    ),
  ]);
}

function differs(was: SurveyQuestion, is: SurveyQuestion): boolean {
  const reworded =
    was.title !== is.title ||
    was.text !== is.text ||
    was.selfText !== is.selfText;
  if (reworded || was.type !== is.type) return true;
  return was.type === 'RATING' && is.type === 'RATING'
    ? !sameScale(was.scale, is.scale)
    : false;
}
