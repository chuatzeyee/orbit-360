import type { ReportTemplateDefinition } from '@orbit360/contract';
import { canonicalOf, checksumOf } from './definition/canonical';

/**
 * The standard template's one version, as code:
 * today's report as a template. General in scope; blocks in the order the
 * report is drawn today (section 2), with today's headings; others
 * are manager, peers and direct reports, pooled across groups and within
 * categories, which are the competencies; overall by the same roll-up;
 * nothing reversed and nothing set aside; one decimal place on the scale's
 * own values; no bands; a gap of 1.0 with today's words; no minimums of its
 * own.
 *
 * NEVER EDIT THIS. Its definition, checksum and identifier are fixed: the
 * migration inserted them, standard-template.spec.ts holds the
 * checksum written out, and start-up refuses a database whose stored version
 * differs (StandardTemplateCheck). A correction is a new template, not a new
 * version.
 */
export const STANDARD_REPORT_TEMPLATE_DEFINITION: ReportTemplateDefinition =
  deepFreeze({
    schemaVersion: 1,
    blocks: [
      { kind: 'HEAD' },
      { kind: 'SUMMARY', beside: false, title: 'Summary' },
      { kind: 'WITHHELD_NOTICE', beside: false },
      { kind: 'HIGHLIGHTS', beside: true, title: 'Highlights' },
      {
        kind: 'WHO_RESPONDED',
        beside: false,
        title: 'Who responded',
        commentCounts: false,
        commentLabel: null,
      },
      {
        kind: 'BY_COMPETENCY',
        beside: false,
        title: 'By category',
        order: 'AS_DEFINED',
      },
      {
        kind: 'BY_RATER_GROUP',
        beside: true,
        title: 'By rater group',
        level: 'COMPETENCIES',
        mapKeys: null,
        showing: 'FIGURES',
        bandSchemeKey: null,
      },
      { kind: 'SPREAD', beside: false, title: 'Spread of ratings' },
      {
        kind: 'QUESTION_BY_QUESTION',
        beside: false,
        title: 'Question by question',
        filter: {
          sectionIds: null,
          categories: null,
          questionTypes: null,
          competencyQuestionsByMap: false,
        },
        showDistributions: false,
        showOthersFigure: true,
        showBand: false,
        showGroupFigures: true,
        bandSchemeKey: null,
      },
      {
        kind: 'COMMENTS',
        beside: false,
        title: 'Comments',
        questionIds: null,
        groups: null,
      },
      {
        kind: 'ANONYMITY_ACCOUNT',
        beside: false,
        title: 'How anonymity works in this report',
      },
    ],
    parts: [],
    scoring: {
      othersGroups: ['MANAGER', 'PEER', 'DIRECT_REPORT'],
      combineGroups: 'POOLED',
      groupWeights: null,
      competencies: null,
      withinCompetency: 'POOLED',
      overall: 'SAME_AS_COMPETENCY',
      reversedQuestionIds: [],
      notApplicable: [],
    },
    display: { decimalPlaces: 1, figures: 'NATIVE' },
    gap: {
      threshold: 1,
      // Today's sentences end "Self 4.2, others 3.0. Others rate it lower."
      // and "Others 4.2, self 3.0. Others rate it higher." (report-derive.ts).
      selfAboveWords: 'Others rate it lower.',
      selfBelowWords: 'Others rate it higher.',
    },
    minimums: { figures: null, comments: null },
    bandSets: [],
    bandSchemes: [],
    maps: null,
    labels: null,
    shortLabels: [],
  });

/** The canonical form the migration stores as the version's definition. */
export const STANDARD_REPORT_TEMPLATE_CANONICAL: string = canonicalOf(
  STANDARD_REPORT_TEMPLATE_DEFINITION,
);

/** SHA-256 of the canonical form: the migration's `content_checksum`, and what start-up compares. */
export const STANDARD_REPORT_TEMPLATE_CHECKSUM: string = checksumOf(
  STANDARD_REPORT_TEMPLATE_DEFINITION,
);

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
