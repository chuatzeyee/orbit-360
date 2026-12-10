import type {
  DefinitionProblem,
  ReportDesign,
  ReportTemplateScope,
  SurveyDefinition,
} from '@orbit360/contract';
import { builtProblems } from '../../report-template/definition/built';
import { publicationProblems } from '../../report-template/definition/completeness';
import { layoutDefinitionOf } from '../migrate/layout-definition';
import { contrastProblems } from './contrast';
import { designFitProblems, namedBy } from './design-fit';
import { dwellProblems } from './motion-rules';
import { blocksOf } from './walk';

/**
 * What a draft of a design may lack but a version may not. A draft that
 * passes `checkDesign` can be saved; it can be published only when this
 * finds nothing: the account of anonymity is in it, every colour pair can
 * be read, every entrance is over before Play turns the page, every band
 * scheme it names exists, it names a questionnaire's sections and questions
 * only if it is for one, and its data settings pass everything version 1
 * asks of them.
 */

const problem = (path: string, message: string): DefinitionProblem => ({
  path,
  message,
});

const prefixed = (
  problems: readonly DefinitionProblem[],
): DefinitionProblem[] =>
  problems.map(({ path, message }) =>
    problem(path === '' ? 'data' : `data.${path}`, message),
  );

function accountProblems(design: ReportDesign): readonly DefinitionProblem[] {
  const has = blocksOf(design).some(
    ({ block }) => block.kind === 'ANONYMITY' && block.variant === 'ACCOUNT',
  );
  return has
    ? []
    : [
        problem(
          'pages',
          'A report must hold the account of how anonymity works. Add an anonymity block of the account kind.',
        ),
      ];
}

function bandProblems(design: ReportDesign): readonly DefinitionProblem[] {
  const schemes = design.data.bandSchemes.map(({ key }) => key);
  return blocksOf(design).flatMap(({ block, path }) =>
    (block.kind === 'TABLE' ||
      block.kind === 'FIGURE' ||
      block.kind === 'KEY') &&
    block.bandSchemeKey !== null &&
    !schemes.includes(block.bandSchemeKey)
      ? [
          problem(
            `${path}.bandSchemeKey`,
            `This design has no band scheme "${block.bandSchemeKey}".`,
          ),
        ]
      : [],
  );
}

function scopeProblems(
  design: ReportDesign,
  scope: ReportTemplateScope,
): readonly DefinitionProblem[] {
  return scope === 'SURVEY'
    ? []
    : namedBy(design).map(({ path }) =>
        problem(
          path,
          'A design for any questionnaire cannot name a section or a question of one.',
        ),
      );
}

/** The problems that are the design's own, whatever questionnaire it meets. */
export function designCompleteness(
  design: ReportDesign,
  scope: ReportTemplateScope,
): readonly DefinitionProblem[] {
  return [
    ...accountProblems(design),
    ...contrastProblems(design.theme, design.pages),
    ...dwellProblems(design),
    ...bandProblems(design),
    ...scopeProblems(design, scope),
  ];
}

/**
 * Everything between a design and publication: its own completeness, its
 * data settings by version 1's rules (their completeness, their fit to the
 * questionnaire's latest version and what reports build), and for a design
 * of one questionnaire the sections and questions it names.
 */
export function designPublicationProblems(
  design: ReportDesign,
  scope: ReportTemplateScope,
  latestSurveyVersion: SurveyDefinition | null,
): readonly DefinitionProblem[] {
  const asVersionOne = layoutDefinitionOf(design.data);
  const named =
    scope === 'SURVEY' && latestSurveyVersion !== null
      ? designFitProblems(design, {
          survey: latestSurveyVersion,
          checkedAgainst: null,
          groupsInUse: null,
        }).filter(({ path }) => !path.startsWith('data'))
      : [];
  return [
    ...designCompleteness(design, scope),
    ...named,
    ...prefixed(publicationProblems(asVersionOne, scope, latestSurveyVersion)),
    ...prefixed(builtProblems(asVersionOne)),
  ];
}
