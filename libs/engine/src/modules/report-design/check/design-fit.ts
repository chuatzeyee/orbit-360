import type {
  DefinitionProblem,
  ReportDesign,
  SurveyDefinition,
  SurveyQuestion,
} from '@orbit360/contract';
import {
  fitProblems,
  type FitTarget,
} from '../../report-template/definition/fit';
import { layoutDefinitionOf } from '../migrate/layout-definition';
import { shapeOfSurvey, weightProblems } from './design-weight';
import { blocksOf } from './walk';

/**
 * Whether a design fits a questionnaire version: every section and question
 * it names is there, and its data settings fit as version 1's do. A design
 * that names nothing fits every questionnaire. Read from the design and the
 * questionnaire only, never from a result.
 */

/** One thing a design names: a section by its key, a question that has figures, a question that has comments. */
interface Named {
  readonly what: 'SECTION' | 'QUESTION' | 'TEXT_QUESTION';
  readonly key: string;
  readonly path: string;
}

/** Everything a design names of a questionnaire, with where it names it. */
export function namedBy(design: Pick<ReportDesign, 'pages'>): readonly Named[] {
  return blocksOf(design).flatMap(({ block, path }): readonly Named[] => {
    if (block.kind === 'COMMENTS') {
      return typeof block.questions === 'string'
        ? []
        : block.questions.map((key, at) => ({
            what: 'TEXT_QUESTION' as const,
            key,
            path: `${path}.questions.${at}`,
          }));
    }
    if (
      block.kind !== 'TABLE' &&
      block.kind !== 'FIGURE' &&
      block.kind !== 'BIG_NUMBER'
    ) {
      return [];
    }
    const { rows } = block.query;
    switch (rows.source) {
      case 'SECTIONS':
        return (rows.keys ?? []).map((key, at) => ({
          what: 'SECTION' as const,
          key,
          path: `${path}.query.rows.keys.${at}`,
        }));
      case 'QUESTIONS':
        return typeof rows.of === 'string'
          ? []
          : [
              {
                what: 'SECTION',
                key: rows.of.section,
                path: `${path}.query.rows.of.section`,
              },
            ];
      case 'ITEMS':
        return rows.items.map(({ kind, key }, at) => ({
          what: kind,
          key,
          path: `${path}.query.rows.items.${at}.key`,
        }));
      default:
        return [];
    }
  });
}

/** Whether a design names a section or a question, and so is for one questionnaire. */
export const namesAQuestionnaire = (
  design: Pick<ReportDesign, 'pages' | 'data'>,
): boolean =>
  namedBy(design).length > 0 ||
  design.data.scoring.competencies !== null ||
  design.data.shortLabels.length > 0;

const questionsOf = (survey: SurveyDefinition): readonly SurveyQuestion[] =>
  survey.sections.flatMap((section) => section.questions);

/** The keys of the sections a report of this questionnaire has under a design: its own competencies, or the categories of the questions that are not text. */
export function sectionKeysOf(
  design: Pick<ReportDesign, 'data'>,
  survey: SurveyDefinition,
): readonly string[] {
  const own = design.data.scoring.competencies;
  if (own !== null) return own.map(({ key }) => key);
  return [
    ...new Set(
      questionsOf(survey)
        .filter(({ type }) => type !== 'TEXT')
        .map(({ category }) => category),
    ),
  ];
}

function namedProblems(
  design: Pick<ReportDesign, 'pages' | 'data'>,
  survey: SurveyDefinition,
): readonly DefinitionProblem[] {
  const questions = questionsOf(survey);
  const sections = sectionKeysOf(design, survey);
  return namedBy(design).flatMap(({ what, key, path }) => {
    if (what === 'SECTION') {
      return sections.includes(key)
        ? []
        : [{ path, message: `The questionnaire has no section "${key}".` }];
    }
    const question = questions.find(({ id }) => id === key);
    if (question === undefined) {
      return [
        {
          path,
          message: 'The questionnaire has no question with this identifier.',
        },
      ];
    }
    const isText = question.type === 'TEXT';
    return isText === (what === 'TEXT_QUESTION')
      ? []
      : [
          {
            path,
            message: isText
              ? `"${question.title}" is a question for comments and has no figure.`
              : `"${question.title}" is not a question for comments.`,
          },
        ];
  });
}

/** Every reason a design does not fit the questionnaire version given: what it names, how much it would draw, then its data settings by version 1's rules. */
export function designFitProblems(
  design: ReportDesign,
  target: FitTarget,
): readonly DefinitionProblem[] {
  return [
    ...namedProblems(design, target.survey),
    ...weightProblems(
      design,
      shapeOfSurvey(design, target.survey, target.groupsInUse),
    ),
    ...fitProblems(layoutDefinitionOf(design.data), target).map(
      ({ path, message }) => ({
        path: path === '' ? 'data' : `data.${path}`,
        message,
      }),
    ),
  ];
}
