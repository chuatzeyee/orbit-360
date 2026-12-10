/**
 * Orbit wire contract: report templates.
 *
 * What crosses the wire when an administrator lists, writes, publishes and
 * previews report templates and binds a template version to a cycle, and the
 * definition of a template, which is the same type in the database, on the
 * wire and in the editor. The route table, with who may
 * call each operation and what it can be refused with, is in
 * the report-template route notes.
 *
 * What a report built with a template carries (`template`, `layout` and the
 * `basis` of every combined figure) is in report.ts, beside the report it is
 * part of; this file comes after report.ts, which it reads for the preview.
 * The enumerations are in enums.ts, as every feature's are.
 *
 * The rule this file keeps: a template can only
 * add protection. Its definition has no field that could lower a minimum,
 * make a group identified, pool groups or comments, name a rater or vary by
 * reader, and no type here gives a withheld result a place for a figure.
 */

import type {
  ErrorBodies,
  IsoDateTime,
  PageRequest,
  PersonRef,
  QuestionId,
  ReportTemplateId,
  ReportTemplateVersionId,
  SearchRequest,
  SectionId,
  SurveyId,
  SurveyVersionId,
  CycleId,
  UserId,
} from './common';
import type { CommentsSayingNothing } from './comments-saying-nothing';
import type {
  BandDirection,
  BandMeaning,
  BandShowing,
  ByRaterGroupLevel,
  CompetencyOrder,
  ItemLevel,
  OtherGroupType,
  OthersCombination,
  OverallRollUp,
  QuestionRollUp,
  QuestionType,
  RaterGroupType,
  ReportExample,
  ReportPreviewSource,
  ReportTemplateScope,
  ReportTemplateState,
  StartingDesign,
  StrengthsSelection,
} from './enums';
import type { RateeReportDetail } from './report';
import type { ReportDesign } from './report-design';
import type {
  AppliedTemplate,
  FigureDisplaySettings,
  NotApplicableValue,
} from './report-layout';

// ─── Fixed identifiers of the standard template ───────────────────

/**
 * The standard template: today's report as a template, general in scope,
 * read-only, with exactly version 1. Its identifiers are fixed: the migration
 * inserts them and every cycle's binding defaults to the version's. A correction to it would be a new template, never a new
 * version. Written here as literals because no server generated them; they
 * are the one place a branded identifier is written by hand.
 */
export const STANDARD_REPORT_TEMPLATE_ID =
  '01400000-0000-4000-8000-000000000001' as ReportTemplateId;
/** Version 1 of the standard template, to which every cycle is bound until an administrator chooses otherwise. */
export const STANDARD_REPORT_TEMPLATE_VERSION_ID =
  '01400000-0000-4000-8000-000000000002' as ReportTemplateVersionId;
/** The standard template's name, as reports and the list of templates say it. */
export const STANDARD_REPORT_TEMPLATE_NAME = 'Standard report';

/**
 * What a report built with the standard template says of it
 * (`RateeReportDetail.template`): version 1, one decimal place, figures on
 * the scale's own values, nothing reversed and nothing set aside.
 */
export const STANDARD_APPLIED_TEMPLATE: AppliedTemplate = {
  templateId: STANDARD_REPORT_TEMPLATE_ID,
  templateVersionId: STANDARD_REPORT_TEMPLATE_VERSION_ID,
  name: STANDARD_REPORT_TEMPLATE_NAME,
  versionNumber: 1,
  isStandard: true,
  display: { decimalPlaces: 1, figures: 'NATIVE' },
  reversedQuestionIds: [],
  notApplicable: [],
  labels: null,
  copyrightLine: null,
};

/**
 * The reel: the report as pages in motion, a design (schema version 2),
 * general in scope and read-only, with exactly version 1. Seeded beside the
 * standard template, with identifiers fixed in the same way; a new cycle is
 * bound to its version.
 */
export const REEL_REPORT_TEMPLATE_ID =
  '01400000-0000-4000-8000-000000000003' as ReportTemplateId;
/** Version 1 of the reel. */
export const REEL_REPORT_TEMPLATE_VERSION_ID =
  '01400000-0000-4000-8000-000000000004' as ReportTemplateVersionId;
/** The reel's name, as reports and the list of templates say it. */
export const REEL_REPORT_TEMPLATE_NAME = 'Reel';

// ─── Gated options ─────────────────────────────

/**
 * Every option of a definition that is gated. The
 * standard's own values are listed too, so that the gate can be read as
 * "every option a definition uses is agreed". Not an enumeration of the
 * product's data: it names settings, and is never stored.
 */
export const RBL_OPTIONS = [
  // Combining groups.
  'POOLED',
  'GROUP_EQUAL',
  'GROUP_WEIGHTED',
  'OTHERS_GROUPS_CHOSEN',
  // Competencies and roll-up.
  'OWN_COMPETENCIES',
  'QUESTION_MEAN',
  'QUESTION_WEIGHTS',
  'SAME_AS_COMPETENCY',
  'COMPETENCY_MEAN',
  'REVERSED_QUESTIONS',
  'NOT_APPLICABLE',
  'MAPS',
  'SHORT_LABELS',
  // Display, bands and the gap.
  'NATIVE',
  'PERCENT_OF_RANGE',
  'DECIMAL_PLACES',
  'BAND_SETS',
  'BAND_ONLY',
  'GAP_SETTINGS',
  // Strengths and areas chosen by band.
  'BY_BAND',
  // Stricter minimums.
  'FIGURE_MINIMUM',
  'COMMENT_MINIMUM',
  // Group labels and the word for others.
  'GROUP_LABELS',
  // Comments that say nothing left out.
  'LEAVE_OUT_SAYING_NOTHING',
] as const;
export type RblOption = (typeof RBL_OPTIONS)[number];
export function isRblOption(value: unknown): value is RblOption {
  return (
    typeof value === 'string' &&
    (RBL_OPTIONS as readonly string[]).includes(value)
  );
}

/**
 * The options a definition may use now: the standard template's, and those
 * adopted since. The schema
 * refuses a definition that uses any other, and the editor does not offer it.
 * Not agreed, so left out: `GROUP_WEIGHTED` and `OTHERS_GROUPS_CHOSEN` (others
 * are all three groups, equally weighted), `QUESTION_WEIGHTS`
 * and `COMPETENCY_MEAN` (equal weights only), `REVERSED_QUESTIONS`
 * and `NOT_APPLICABLE` (dropped), `PERCENT_OF_RANGE` (dropped), `GAP_SETTINGS` (the standard's gap stands) and
 * `COMMENT_MINIMUM` (agreed, but deferred for v1).
 */
export const RBL_AGREED_OPTIONS: readonly RblOption[] = [
  // The standard's own.
  'POOLED',
  'SAME_AS_COMPETENCY',
  'NATIVE',
  //
  'GROUP_EQUAL',
  //
  'OWN_COMPETENCIES',
  'QUESTION_MEAN',
  'MAPS',
  'SHORT_LABELS',
  //
  'DECIMAL_PLACES',
  'BAND_SETS',
  'BAND_ONLY',
  //
  'BY_BAND',
  //
  'FIGURE_MINIMUM',
  //
  'GROUP_LABELS',
  //
  'LEAVE_OUT_SAYING_NOTHING',
];

// ─── Numbers ──────────────────────────────────────────────────────

/** The limits of the rule, which the schema enforces. Lengths are in characters. */
export const RBL_LIMITS = {
  nameLength: 200,
  descriptionLength: 2000,
  blocks: 30,
  titleLength: 120,
  textLength: 4000,
  competencies: 40,
  competencyNameLength: 120,
  weightMin: 1,
  weightMax: 10,
  strengthsAndAreasMin: 1,
  strengthsAndAreasMax: 10,
  bandsMin: 2,
  bandsMax: 5,
  bandLabelLength: 40,
  bandSets: 8,
  bandSchemes: 3,
  maps: 10,
  mapNameLength: 120,
  parts: 12,
  partNameLength: 80,
  groupLabelLength: 40,
  othersWordLength: 40,
  shortLabelLength: 120,
  copyrightLineLength: 200,
  minimumMin: 3,
  minimumMax: 20,
  definitionBytes: 256 * 1024,
} as const;

// ─── The definition, schema version 1 ───────────────────────

/** The `schemaVersion`s ever published. A reader supports every one; a definition is never migrated in place. */
export const REPORT_TEMPLATE_SCHEMA_VERSIONS = [1, 2] as const;
export type ReportTemplateSchemaVersion =
  (typeof REPORT_TEMPLATE_SCHEMA_VERSIONS)[number];

/** What every block but the head has: whether it stands beside the block after it on a wide screen. */
interface BlockBase<Kind extends string> {
  readonly kind: Kind;
  readonly beside: boolean;
}

/** A block with a title of 1 to 120 characters. */
interface TitledBlock<Kind extends string> extends BlockBase<Kind> {
  readonly title: string;
}

/** The head: always first; it cannot be removed or moved and has no setting. */
export interface HeadBlock {
  readonly kind: 'HEAD';
}

export type SummaryBlock = TitledBlock<'SUMMARY'>;
/** No setting but *beside*: its wording is the reporting feature's. */
export type WithheldNoticeBlock = BlockBase<'WITHHELD_NOTICE'>;
export type HighlightsBlock = TitledBlock<'HIGHLIGHTS'>;

/** Who responded: in every template; the released comments of each shown group under a label, if asked. */
export interface WhoRespondedBlock extends TitledBlock<'WHO_RESPONDED'> {
  readonly commentCounts: boolean;
  /** The label of the comment counts, 1 to 40 characters; `null` where `commentCounts` is false. */
  readonly commentLabel: string | null;
}

/** The account of how anonymity works: in every template, last, its wording fixed. */
export type AnonymityAccountBlock = TitledBlock<'ANONYMITY_ACCOUNT'>;

export interface OverallBlock extends TitledBlock<'OVERALL'> {
  readonly selfBeside: boolean;
}

export interface ByCompetencyBlock extends TitledBlock<'BY_COMPETENCY'> {
  readonly order: CompetencyOrder;
}

export interface ByRaterGroupBlock extends TitledBlock<'BY_RATER_GROUP'> {
  readonly level: ByRaterGroupLevel;
  /** The maps shown, by key, in order; `null` for every map. Only with `MAPS_AND_COMPETENCIES`. */
  readonly mapKeys: readonly string[] | null;
  readonly showing: BandShowing;
  /** The band scheme by key; `null` where `showing` is `FIGURES`. */
  readonly bandSchemeKey: string | null;
}

export type SpreadBlock = TitledBlock<'SPREAD'>;

/** The highest and lowest others' figures, with N_s and N_a from 1 to 10. */
export interface HighestAndLowestSelection {
  readonly kind: Extract<StrengthsSelection, 'HIGHEST_AND_LOWEST'>;
  readonly strengths: number;
  readonly areas: number;
}

/** Every item in a band marking a strength or an area to develop. */
export interface ByBandSelection {
  readonly kind: Extract<StrengthsSelection, 'BY_BAND'>;
  readonly bandSchemeKey: string;
  readonly countsPerMap: boolean;
}

export interface StrengthsAndAreasBlock
  extends TitledBlock<'STRENGTHS_AND_AREAS'> {
  readonly level: ItemLevel;
  readonly selection: HighestAndLowestSelection | ByBandSelection;
}

export interface SelfAndOthersBlock extends TitledBlock<'SELF_AND_OTHERS'> {
  readonly level: ItemLevel;
}

/**
 * Which questions a block shows. Each list `null` means no filter on it.
 * Sections are for survey-scoped templates only.
 */
export interface QuestionFilter {
  readonly sectionIds: readonly SectionId[] | null;
  readonly categories: readonly string[] | null;
  readonly questionTypes: readonly QuestionType[] | null;
  /** The template's competency questions under their maps, in place of the survey's order. */
  readonly competencyQuestionsByMap: boolean;
}

export interface QuestionByQuestionBlock
  extends TitledBlock<'QUESTION_BY_QUESTION'> {
  readonly filter: QuestionFilter;
  readonly showDistributions: boolean;
  readonly showOthersFigure: boolean;
  readonly showBand: boolean;
  readonly showGroupFigures: boolean;
  /** The band scheme by key; `null` where `showBand` is false. */
  readonly bandSchemeKey: string | null;
}

export interface CommentsBlock extends TitledBlock<'COMMENTS'> {
  /** The text questions shown; `null` for all (choosing is for survey-scoped templates only). */
  readonly questionIds: readonly QuestionId[] | null;
  /** The groups whose comments are shown; `null` for all. Comments stay by group and are never pooled. */
  readonly groups: readonly RaterGroupType[] | null;
}

/** Plain text, 1 to 4,000 characters, shown as characters and never as markup. */
export interface TextBlock extends TitledBlock<'TEXT'> {
  readonly text: string;
}

export interface BandLegendBlock extends TitledBlock<'BAND_LEGEND'> {
  readonly bandSchemeKey: string;
}

/** One block of a template. Narrow by `kind`. */
export type ReportBlock =
  | HeadBlock
  | SummaryBlock
  | WithheldNoticeBlock
  | HighlightsBlock
  | WhoRespondedBlock
  | AnonymityAccountBlock
  | OverallBlock
  | ByCompetencyBlock
  | ByRaterGroupBlock
  | SpreadBlock
  | StrengthsAndAreasBlock
  | SelfAndOthersBlock
  | QuestionByQuestionBlock
  | CommentsBlock
  | TextBlock
  | BandLegendBlock;

/** A named part: a run of blocks from `firstBlockIndex` to `lastBlockIndex`, never the head. */
export interface ReportPart {
  readonly name: string;
  readonly firstBlockIndex: number;
  readonly lastBlockIndex: number;
}

/** One question of a competency, with its weight under `QUESTION_MEAN` (1 to 10; 1 otherwise). */
export interface CompetencyQuestion {
  readonly questionId: QuestionId;
  readonly weight: number;
}

/** A competency of the template's own (survey-scoped only). */
export interface CompetencyDefinition {
  readonly key: string;
  readonly name: string;
  readonly questions: readonly CompetencyQuestion[];
  /** Its weight under `COMPETENCY_MEAN` (1 to 10; 1 otherwise). */
  readonly weight: number;
}

/** A group weight under `GROUP_WEIGHTED`, 1 to 10. */
export interface GroupWeight {
  readonly raterGroupType: OtherGroupType;
  readonly weight: number;
}

/** How combined figures are worked out. Every setting has the standard's value unless the template changes it. */
export interface ScoringConfiguration {
  /** The groups that make up others; non-empty. Self is never one. */
  readonly othersGroups: readonly OtherGroupType[];
  readonly combineGroups: OthersCombination;
  /** Under `GROUP_WEIGHTED`, one for each group of others; `null` otherwise. */
  readonly groupWeights: readonly GroupWeight[] | null;
  /** The template's own competencies; `null` for the survey version's categories. */
  readonly competencies: readonly CompetencyDefinition[] | null;
  readonly withinCompetency: QuestionRollUp;
  readonly overall: OverallRollUp;
  readonly reversedQuestionIds: readonly QuestionId[];
  readonly notApplicable: readonly NotApplicableValue[];
}

/** The gap between self and others worth pointing out: 0.1 to the width of the scale, in steps of 0.1, on the shown basis. */
export interface GapSettings {
  readonly threshold: number;
  readonly selfAboveWords: string;
  readonly selfBelowWords: string;
}

/**
 * Minimums a template adds: each `null`, or 3 to 20. They only raise
 * the cycle's minimum for anonymous groups; identified groups have none. The
 * one for comments is deferred.
 */
export interface TemplateMinimums {
  readonly figures: number | null;
  readonly comments: number | null;
}

/** One band: its label (1 to 40 characters), its lower bound on the shown basis, and what it marks. */
export interface BandDefinition {
  readonly label: string;
  /** A figure as shown at or above this bound, and below the next band's, is in the band. The lowest band's is the scale's lowest value. */
  readonly lowerBound: number;
  readonly meaning: BandMeaning;
}

/** A set of 2 to 5 bands covering the main scale, read either way. */
export interface BandSetDefinition {
  readonly key: string;
  readonly name: string;
  readonly direction: BandDirection;
  readonly bands: readonly BandDefinition[];
}

/** The band set one map's figures are read against. */
export interface MapBandSet {
  readonly mapKey: string;
  readonly bandSetKey: string;
}

/** A band scheme: one band set for each map, and one for what is in no map. */
export interface BandSchemeDefinition {
  readonly key: string;
  readonly name: string;
  readonly defaultBandSetKey: string;
  readonly byMap: readonly MapBandSet[];
}

/** A map: a named, ordered group of the template's competencies. */
export interface MapDefinition {
  readonly key: string;
  readonly name: string;
  readonly competencyKeys: readonly string[];
}

/** One rater group's label (1 to 40 characters, no two the same). */
export interface GroupLabel {
  readonly raterGroupType: RaterGroupType;
  readonly label: string;
}

/** The template's names for the groups, self, others and comments. Wire values, files and audit keep the product's names. */
export interface GroupLabels {
  readonly groups: readonly GroupLabel[];
  readonly others: string;
  readonly comments: string;
}

/** A question's short label, 1 to 120 characters (survey-scoped only). */
export interface ShortLabel {
  readonly questionId: QuestionId;
  readonly label: string;
}

/**
 * A report template's definition, schema version 1: the same type in the
 * database (`report_template_versions.definition` and the draft), on the
 * wire and in the editor. Validated by one schema at every entry, unknown
 * fields refused.
 */
export interface ReportTemplateDefinition {
  readonly schemaVersion: 1;
  /** In order; the head first and the account of anonymity last. At most 30. */
  readonly blocks: readonly ReportBlock[];
  /** At most 12; empty for none. */
  readonly parts: readonly ReportPart[];
  readonly scoring: ScoringConfiguration;
  readonly display: FigureDisplaySettings;
  readonly gap: GapSettings;
  readonly minimums: TemplateMinimums;
  /** At most 8; empty for no bands. */
  readonly bandSets: readonly BandSetDefinition[];
  /** At most 3. */
  readonly bandSchemes: readonly BandSchemeDefinition[];
  /** At most 10; `null` for none (survey-scoped only). */
  readonly maps: readonly MapDefinition[] | null;
  /** `null` for the product's names. */
  readonly labels: GroupLabels | null;
  /** Empty for none (survey-scoped only). */
  readonly shortLabels: readonly ShortLabel[];
  /**
   * What reports do with comments that say nothing:
   * `KEEP` them, or `LEAVE_OUT` (option `LEAVE_OUT_SAYING_NOTHING`). Absent
   * in every definition written before an earlier decision, the standard's among them,
   * and then read as `KEEP`, so their checksums and reports are unchanged. Never `undefined`: absent, or one of the two.
   */
  readonly commentsSayingNothing?: CommentsSayingNothing;
  /**
   * The copyright line the template's reports carry: plain
   * text on one line, 1 to 200 characters; `null` for none. Absent in every
   * definition written before an earlier decision, the standard's among them; the server then
   * reads the line of that time. Never `undefined`.
   */
  readonly copyrightLine?: string | null;
}

/**
 * A definition as it is stored and sent: schema version 1, or a design
 * (schema version 2, report-design.ts). Narrow by `schemaVersion`. A stored
 * version 1 is never rewritten; a reader turns it into a design when it
 * reads it.
 */
export type StoredReportDefinition = ReportTemplateDefinition | ReportDesign;

// ─── Error codes ─────────────────────────────────

/** The refusals of this feature that the platform's codes do not tell apart. The set is closed. */
export const RBL_ERROR_CODES = [
  /** No such template or version. Given to administrators only. */
  'REPORT_TEMPLATE_NOT_FOUND',
  /** The name is another template's, without regard to letter case or surrounding spaces. */
  'REPORT_TEMPLATE_NAME_TAKEN',
  /** A draft save or publication made from an earlier edit token. */
  'REPORT_TEMPLATE_STALE',
  /** Publication of a draft that breaks the rule; the details list each problem. */
  'REPORT_TEMPLATE_INCOMPLETE',
  /** A change asked of the standard template. */
  'REPORT_TEMPLATE_READ_ONLY',
  /** Binding a withdrawn version, or a version of an archived template. */
  'REPORT_TEMPLATE_NOT_ON_OFFER',
  /** Binding or previewing a version that does not fit the cycle's survey version; the details list why. */
  'REPORT_TEMPLATE_DOES_NOT_FIT',
  /** Binding a survey-scoped version to a cycle of another survey version without confirming the changed questions. */
  'REPORT_TEMPLATE_CONFIRMATION_NEEDED',
  /** Changing the binding of a cycle whose results have been released. */
  'CYCLE_REPORT_TEMPLATE_FROZEN',
  /** A binding change made from an earlier binding than the cycle now has. */
  'CYCLE_REPORT_TEMPLATE_STALE',
] as const;
export type RblErrorCode = (typeof RBL_ERROR_CODES)[number];
export function isRblErrorCode(value: unknown): value is RblErrorCode {
  return (
    typeof value === 'string' &&
    (RBL_ERROR_CODES as readonly string[]).includes(value)
  );
}

/** The one HTTP status each code of this feature is answered with. */
export const RBL_ERROR_STATUS: Readonly<Record<RblErrorCode, number>> = {
  REPORT_TEMPLATE_NOT_FOUND: 404,
  REPORT_TEMPLATE_NAME_TAKEN: 409,
  REPORT_TEMPLATE_STALE: 409,
  REPORT_TEMPLATE_INCOMPLETE: 422,
  REPORT_TEMPLATE_READ_ONLY: 409,
  REPORT_TEMPLATE_NOT_ON_OFFER: 409,
  REPORT_TEMPLATE_DOES_NOT_FIT: 422,
  REPORT_TEMPLATE_CONFIRMATION_NEEDED: 409,
  CYCLE_REPORT_TEMPLATE_FROZEN: 409,
  CYCLE_REPORT_TEMPLATE_STALE: 409,
};

/**
 * One problem with a definition: where it
 * is, as a path into the definition such as `blocks.3.title`, and what it
 * is, in plain words that name the block, setting, question, competency,
 * category, group or scale concerned.
 */
export interface DefinitionProblem {
  readonly path: string;
  readonly message: string;
}

/** Details of `REPORT_TEMPLATE_INCOMPLETE` and `REPORT_TEMPLATE_DOES_NOT_FIT`: every problem found. */
export interface DefinitionProblemsDetails {
  readonly problems: readonly DefinitionProblem[];
}

/** A question changed between the survey version a template was checked against and the cycle's. */
export interface ChangedQuestion {
  readonly questionId: QuestionId;
  readonly title: string;
}

/** Details of `REPORT_TEMPLATE_CONFIRMATION_NEEDED`: the questions to confirm, to be sent back in `confirmedChangedQuestions`. */
export interface ConfirmationNeededDetails {
  readonly checkedAgainstSurveyVersionId: SurveyVersionId;
  readonly cycleSurveyVersionId: SurveyVersionId;
  readonly changedQuestions: readonly ChangedQuestion[];
}

/** The details each code of this feature carries; `undefined` where it carries none. */
export interface RblErrorDetails {
  readonly REPORT_TEMPLATE_NOT_FOUND: undefined;
  readonly REPORT_TEMPLATE_NAME_TAKEN: undefined;
  readonly REPORT_TEMPLATE_STALE: undefined;
  readonly REPORT_TEMPLATE_INCOMPLETE: DefinitionProblemsDetails;
  readonly REPORT_TEMPLATE_READ_ONLY: undefined;
  readonly REPORT_TEMPLATE_NOT_ON_OFFER: undefined;
  readonly REPORT_TEMPLATE_DOES_NOT_FIT: DefinitionProblemsDetails;
  readonly REPORT_TEMPLATE_CONFIRMATION_NEEDED: ConfirmationNeededDetails;
  readonly CYCLE_REPORT_TEMPLATE_FROZEN: undefined;
  readonly CYCLE_REPORT_TEMPLATE_STALE: undefined;
}

/** The error of any refusal this feature itself gives. An operation's failures are `FailureEnvelope<PlatformError | RblError>`. */
export type RblError = ErrorBodies<RblErrorCode, RblErrorDetails>;

// ─── Templates and versions ────────────────────────────────

/** The survey a survey-scoped template is for. */
export interface ReportTemplateSurveyRef {
  readonly id: SurveyId;
  readonly title: string;
}

/** Query of the route: a page of templates, searched by name; archived ones only when asked. */
export interface ReportTemplateListRequest extends PageRequest, SearchRequest {
  readonly includeArchived?: boolean;
}

/** One row of the list of templates. */
export interface ReportTemplateSummary {
  readonly id: ReportTemplateId;
  readonly name: string;
  readonly description: string | null;
  readonly scope: ReportTemplateScope;
  /** `null` exactly when `scope` is `GENERAL`. */
  readonly survey: ReportTemplateSurveyRef | null;
  readonly isStandard: boolean;
  readonly state: ReportTemplateState;
  /** `null` while never published. */
  readonly latestVersionNumber: number | null;
  readonly hasDraft: boolean;
  /** The cycles bound to any of its versions. */
  readonly boundCycleCount: number;
  readonly updatedAt: IsoDateTime;
}

/** One version in a template's history. */
export interface ReportTemplateVersionSummary {
  readonly id: ReportTemplateVersionId;
  readonly versionNumber: number;
  readonly publishedAt: IsoDateTime;
  /** `null` only for the standard template's version. */
  readonly publishedBy: PersonRef | null;
  /** Every published version is on offer in v1. */
  readonly onOffer: boolean;
  /** SHA-256 of the canonical definition, 64 hexadecimal characters. */
  readonly contentChecksum: string;
}

/** A template's draft: its definition, its edit token and what stands between it and publication. */
export interface ReportTemplateDraft {
  readonly definition: StoredReportDefinition;
  /** The copyright line as reports read it: the definition's, or the line of the time where the definition has no such field; `null` for none. */
  readonly copyrightLine: string | null;
  /** The edit token every save must carry. */
  readonly editCounter: number;
  /** Every problem of the rule, empty when it can be published. */
  readonly problems: readonly DefinitionProblem[];
}

/** A template as the editor reads it. */
export interface ReportTemplateDetail extends ReportTemplateSummary {
  /** `null` when there is no draft; always for the standard. */
  readonly draft: ReportTemplateDraft | null;
  /** Newest first. */
  readonly versions: readonly ReportTemplateVersionSummary[];
  /** `null` only for the standard. */
  readonly createdBy: PersonRef | null;
  readonly createdAt: IsoDateTime;
}

/** One version, read-only. */
export interface ReportTemplateVersionDetail
  extends ReportTemplateVersionSummary {
  readonly templateId: ReportTemplateId;
  readonly templateName: string;
  readonly definition: StoredReportDefinition;
  /** The copyright line as reports read it; `null` for none. */
  readonly copyrightLine: string | null;
  /** The survey version it was checked against when published; `null` exactly when general. */
  readonly checkedAgainstSurveyVersionId: SurveyVersionId | null;
}

/** Body of the route: a new template, its draft a copy of the standard's definition or of the version named. */
export interface CreateReportTemplateRequest {
  readonly name: string;
  readonly description: string | null;
  /** The survey it is for; `null` for a design that adapts to any questionnaire, which only a design can be. */
  readonly surveyId: SurveyId | null;
  /** The version to copy; `null` for the standard template's, or for the starting design named. */
  readonly copyFromVersionId: ReportTemplateVersionId | null;
  /**
   * The starting design the draft is a copy of, as a design (schema version
   * 2). Absent or `null` copies a version, as before; given, it stands in
   * place of `copyFromVersionId`, which must then be `null`.
   */
  readonly startFrom?: StartingDesign | null;
}

/** Body of the route: the whole draft, with the edit token it was loaded with. */
export interface SaveReportTemplateDraftRequest {
  readonly editCounter: number;
  readonly name: string;
  readonly description: string | null;
  readonly definition: StoredReportDefinition;
}

/** Body of the route: publish the draft as it stood at this edit token. */
export interface PublishReportTemplateRequest {
  readonly editCounter: number;
}

// ─── Preview ─────────────────────────────────────────────────────

/** A preview on example data: writes nothing. */
export interface ExamplePreviewSource {
  readonly kind: Extract<ReportPreviewSource, 'EXAMPLE'>;
  readonly example: ReportExample;
}

/** A preview on a closed cycle's stored results, through the access decision; writes one `REPORT_PREVIEWED` entry. */
export interface CyclePreviewSource {
  readonly kind: Extract<ReportPreviewSource, 'CYCLE'>;
  readonly cycleId: CycleId;
  readonly rateeId: UserId;
}

/** Body of the route: a definition, and what it is (a draft of a template, a version, or neither), shown against a source. */
export interface ReportPreviewRequest {
  readonly definition: StoredReportDefinition;
  /** The template previewed, for the audit entry; `null` for a definition not yet saved. */
  readonly templateId: ReportTemplateId | null;
  /** The version previewed; `null` for a draft. */
  readonly templateVersionId: ReportTemplateVersionId | null;
  readonly source: ExamplePreviewSource | CyclePreviewSource;
}

/** Reply of the route: the report as the definition would build it, said to be a preview. */
export interface ReportPreview {
  readonly source: ReportPreviewSource;
  /** Whether the report is built on example data, which the banner says. */
  readonly isExampleData: boolean;
  readonly report: RateeReportDetail;
}

// ─── A cycle's binding ───────────────────────────────────

/** The template version a cycle is bound to, and when its results were first released. */
export interface CycleReportTemplateBinding {
  readonly cycleId: CycleId;
  readonly templateId: ReportTemplateId;
  readonly templateName: string;
  readonly templateVersionId: ReportTemplateVersionId;
  readonly versionNumber: number;
  readonly isStandard: boolean;
  /**
   * When the cycle's results were first released; `null` while they never
   * were. Written by the release and kept as information: the freeze it
   * imposed is lifted for now and the binding
   * may still change; it is here for when the rule is restored.
   */
  readonly frozenAt: IsoDateTime | null;
}

/** Body of the route. */
export interface ChangeCycleReportTemplateRequest {
  readonly templateVersionId: ReportTemplateVersionId;
  /** The version the administrator saw bound; a different current binding is `CYCLE_REPORT_TEMPLATE_STALE`. */
  readonly expectedCurrentVersionId: ReportTemplateVersionId;
  /** The changed questions confirmed, as `REPORT_TEMPLATE_CONFIRMATION_NEEDED` listed them; empty when none was asked; at most `SURVEY_LIMITS.maxQuestions`. */
  readonly confirmedChangedQuestions: readonly QuestionId[];
}
