import type {
  ReportBlock,
  ReportBlockKind,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import { BLOCK_NAMES } from '../words';

const ALL_QUESTIONS = {
  sectionIds: null,
  categories: null,
  questionTypes: null,
  competencyQuestionsByMap: false,
} as const;

type TitledKind = Exclude<ReportBlockKind, 'HEAD' | 'WITHHELD_NOTICE'>;

/**
 * A new block of a kind, full width, titled with the kind's name and set as the
 * standard sets it. A kind that names a band scheme takes the template's first; the
 * editor offers such a kind only once there is one.
 */
export function newBlock(
  kind: ReportBlockKind,
  definition: ReportTemplateDefinition,
): ReportBlock {
  switch (kind) {
    case 'HEAD':
      return { kind };
    case 'WITHHELD_NOTICE':
      return { kind, beside: false };
    default:
      return newTitledBlock(kind, definition);
  }
}

/** A new block of a kind that carries a title, set as the standard sets it. */
function newTitledBlock(
  kind: TitledKind,
  definition: ReportTemplateDefinition,
): ReportBlock {
  const base = { beside: false, title: BLOCK_NAMES[kind] } as const;
  switch (kind) {
    case 'SUMMARY':
    case 'HIGHLIGHTS':
    case 'ANONYMITY_ACCOUNT':
    case 'SPREAD':
      return { kind, ...base };
    case 'WHO_RESPONDED':
      return { kind, ...base, commentCounts: false, commentLabel: null };
    case 'OVERALL':
      return { kind, ...base, selfBeside: true };
    case 'BY_COMPETENCY':
      return { kind, ...base, order: 'AS_DEFINED' };
    case 'SELF_AND_OTHERS':
      return { kind, ...base, level: 'COMPETENCY' };
    case 'COMMENTS':
      return { kind, ...base, questionIds: null, groups: null };
    case 'TEXT':
      return { kind, ...base, text: '' };
    case 'BAND_LEGEND':
      return {
        kind,
        ...base,
        bandSchemeKey: definition.bandSchemes[0]?.key ?? '',
      };
    default:
      return newDetailedBlock(kind, base);
  }
}

type DetailedKind =
  | 'BY_RATER_GROUP'
  | 'STRENGTHS_AND_AREAS'
  | 'QUESTION_BY_QUESTION';

/** A new block of a kind with several settings of its own. */
function newDetailedBlock(
  kind: DetailedKind,
  base: { readonly beside: false; readonly title: string },
): ReportBlock {
  switch (kind) {
    case 'BY_RATER_GROUP':
      return {
        kind,
        ...base,
        level: 'COMPETENCIES',
        mapKeys: null,
        showing: 'FIGURES',
        bandSchemeKey: null,
      };
    case 'STRENGTHS_AND_AREAS':
      return {
        kind,
        ...base,
        level: 'COMPETENCY',
        selection: { kind: 'HIGHEST_AND_LOWEST', strengths: 3, areas: 3 },
      };
    case 'QUESTION_BY_QUESTION':
      return {
        kind,
        ...base,
        filter: ALL_QUESTIONS,
        showDistributions: false,
        showOthersFigure: true,
        showBand: false,
        showGroupFigures: true,
        bandSchemeKey: null,
      };
  }
}
