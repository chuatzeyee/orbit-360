/**
 * Orbit wire contract: a report design, schema version 2 of a report
 * template's definition. Version 1 (report-template.ts) stays readable for
 * ever and is never rewritten; a reader turns it into a design when it reads
 * it.
 *
 * A design is the version 1 data settings, carried unchanged, with a theme,
 * a motion and 1 to 40 pages. The blocks of a page sit on a grid of 12
 * columns by a first column and a span; their order in the list is the order
 * of reading, of focus and of the entrance, and the rows flow, so nothing
 * can overlap and there is no row to store.
 *
 * The rule this file keeps is the template's: a design can only add
 * protection. Nothing here can lower a minimum, make a group identified,
 * pool comments, name a rater or cut finer than a question and a rater
 * group, and no block has a setting for how a withheld result is drawn.
 */
import type { QuestionId } from './common';
import type {
  AnonymityVariant,
  BlockStand,
  Calculation,
  DesignMergeField,
  FigureType,
  HeadingLevel,
  HeadingSize,
  KeyVariant,
  MarkVariant,
  PageAlign,
  PageNumberFormat,
  PageShowWhen,
  PageTransition,
  RaterGroupType,
  RepeatOver,
  RepeatWhenNone,
  SeparatorStyle,
  SpacerSize,
  TableStyle,
  WhoRespondedStyle,
} from './enums';
import type { DesignQuery } from './report-design-query';
import type { MergeText, ReportRichText } from './report-design-text';
import type {
  BlockMotion,
  DesignMotion,
  DesignTheme,
  PageField,
} from './report-design-theme';
import type { ReportTemplateDefinition } from './report-template';

/** The limits of a design, which the schema enforces. Lengths are in characters. */
export const DESIGN_LIMITS = {
  designBytes: 200 * 1024,
  pages: 40,
  blocksPerPage: 24,
  blocks: 300,
  idLength: 24,
  pageNameLength: 80,
  chapterLength: 40,
  headingLength: 200,
  labelLength: 80,
  richTextCharacters: 8000,
  richTextRuns: 400,
  richTextCharactersInAll: 120_000,
  queryItems: 40,
  pickMax: 10,
  queryLimitMax: 60,
  extraColumns: 4,
  facts: 8,
  markLines: 3,
  perPageMin: 1,
  perPageMax: 60,
  columns: 12,
  /** The most figures (a row by a column) and comment cells a design may draw for one report, repeats run out. */
  resolvedCells: 12_000,
  /** The most blocks a design may draw for one report, repeats and continuation pages run out. */
  resolvedBlocks: 1_500,
} as const;

/**
 * The data settings of a design: version 1's, field for field. The cell
 * rules, the scoring, the gate of agreed options and the fit checks all read
 * these and nothing else of a design.
 */
export type DesignData = Pick<
  ReportTemplateDefinition,
  | 'scoring'
  | 'display'
  | 'gap'
  | 'minimums'
  | 'bandSets'
  | 'bandSchemes'
  | 'maps'
  | 'labels'
  | 'shortLabels'
  | 'commentsSayingNothing'
  | 'copyrightLine'
>;

/** The names of the data settings, in the order version 1 lists them. */
export const DESIGN_DATA_FIELDS = [
  'scoring',
  'display',
  'gap',
  'minimums',
  'bandSets',
  'bandSchemes',
  'maps',
  'labels',
  'shortLabels',
  'commentsSayingNothing',
  'copyrightLine',
] as const satisfies readonly (keyof DesignData)[];

/** Two blocks on neighbouring pages with one key travel as one thing; by subject, a row carries to its subject's own page. */
export interface BlockCarry {
  readonly key: string;
  readonly bySubject: boolean;
}

interface BlockBase<Kind extends string> {
  /** A slug, unique in the design. */
  readonly id: string;
  readonly kind: Kind;
  /** The first column, 1 to 12. */
  readonly col: number;
  /** 1 to 12, and never past the twelfth column. */
  readonly span: number;
  readonly motion: BlockMotion;
  readonly carry: BlockCarry | null;
  /** A block may repeat inside a page that does not. */
  readonly repeat: RepeatOver | null;
  /** Where it stands up and down; left out, the page decides by what the block is. */
  readonly stand?: BlockStand;
}

export interface HeadingDesignBlock extends BlockBase<'HEADING'> {
  readonly text: MergeText;
  readonly level: HeadingLevel;
  readonly size: HeadingSize;
}

export interface RichTextDesignBlock extends BlockBase<'RICH_TEXT'> {
  readonly doc: ReportRichText;
}

export interface TableDesignBlock extends BlockBase<'TABLE'> {
  readonly query: DesignQuery;
  /** Up to four more columns, each a calculation that takes no series. */
  readonly extraColumns: readonly Calculation[];
  readonly style: TableStyle;
  readonly headers: boolean;
  /** The band scheme whose bands stand beside the figures; `null` for none. */
  readonly bandSchemeKey: string | null;
  /** Rows to a page before a continuation page; `null` for all on one. */
  readonly perPage: number | null;
}

export interface FigureDesignBlock extends BlockBase<'FIGURE'> {
  readonly query: DesignQuery;
  readonly type: FigureType;
  readonly bandSchemeKey: string | null;
  readonly perPage: number | null;
}

export interface BigNumberDesignBlock extends BlockBase<'BIG_NUMBER'> {
  /** A query that gives one cell. */
  readonly query: DesignQuery;
  /** 0 to 80 characters. */
  readonly label: string;
  readonly countUp: boolean;
  /** The report's own sentences on what the figure covers and what is not included. */
  readonly basisSentences: boolean;
}

export interface SeparatorDesignBlock extends BlockBase<'SEPARATOR'> {
  readonly style: SeparatorStyle;
}

export interface SpacerDesignBlock extends BlockBase<'SPACER'> {
  readonly size: SpacerSize;
}

/** Comments by question and by group, never pooled. */
export interface CommentsDesignBlock extends BlockBase<'COMMENTS'> {
  /** Every text question, the question of the repeat, or those chosen. */
  readonly questions: 'ALL' | 'SUBJECT' | readonly QuestionId[];
  /** `null` for every group. Leaving a group out is said as the design's choice, never as withheld. */
  readonly groups: readonly RaterGroupType[] | null;
  /** Comments to a page before a continuation page; `null` for all on one. */
  readonly perPage: number | null;
}

export interface WhoRespondedDesignBlock extends BlockBase<'WHO_RESPONDED'> {
  readonly style: WhoRespondedStyle;
  readonly commentCounts: boolean;
}

export interface AnonymityDesignBlock extends BlockBase<'ANONYMITY'> {
  readonly variant: AnonymityVariant;
}

export interface PageNumberDesignBlock extends BlockBase<'PAGE_NUMBER'> {
  readonly format: PageNumberFormat;
}

export type CopyrightDesignBlock = BlockBase<'COPYRIGHT'>;

export interface DesignFact {
  /** 1 to 80 characters. */
  readonly label: string;
  readonly field: DesignMergeField;
}

export interface FactsDesignBlock extends BlockBase<'FACTS'> {
  /** 1 to 8. */
  readonly facts: readonly DesignFact[];
}

export interface KeyDesignBlock extends BlockBase<'KEY'> {
  readonly variant: KeyVariant;
  /** The band scheme of a `BANDS` key; `null` otherwise. */
  readonly bandSchemeKey: string | null;
}

export interface MarkDesignBlock extends BlockBase<'MARK'> {
  readonly variant: MarkVariant;
  /** The lines set in the middle of the mark, each text with merge fields: 0 to 3, each 1 to 200 characters. */
  readonly lines: readonly MergeText[];
}

/** One block of a design as it is stored. Narrow by `kind`. */
export type DesignBlock =
  | HeadingDesignBlock
  | RichTextDesignBlock
  | TableDesignBlock
  | FigureDesignBlock
  | BigNumberDesignBlock
  | SeparatorDesignBlock
  | SpacerDesignBlock
  | CommentsDesignBlock
  | WhoRespondedDesignBlock
  | AnonymityDesignBlock
  | PageNumberDesignBlock
  | CopyrightDesignBlock
  | FactsDesignBlock
  | KeyDesignBlock
  | MarkDesignBlock;

/** The kinds a design may store: every kind but `STATEMENT`. */
export type StoredDesignBlockKind = DesignBlock['kind'];

/** Every second page of a repeat, as the reel turns white and paper. */
export interface RepeatAlternate {
  readonly field: PageField;
  readonly transition: PageTransition;
}

export interface RepeatRule {
  readonly over: RepeatOver;
  readonly whenNone: RepeatWhenNone;
  readonly alternate: RepeatAlternate | null;
}

export interface DesignPage {
  /** A slug, unique in the design: the page's key in the address. */
  readonly id: string;
  /** 1 to 80 characters; on a repeating page it may hold `{SUBJECT}`. */
  readonly name: MergeText;
  /** 0 to 40 characters; neighbouring pages with the same text are one chapter. */
  readonly chapter: string;
  readonly field: PageField;
  readonly align: PageAlign;
  readonly transition: PageTransition;
  /** `null` takes the design's. */
  readonly dwellMs: number | null;
  /** Whether Play goes on from this page. */
  readonly auto: boolean;
  readonly showWhen: PageShowWhen;
  readonly repeat: RepeatRule | null;
  /** 0 to 24. */
  readonly blocks: readonly DesignBlock[];
}

/**
 * A report design: schema version 2 of a template's definition. The same
 * type in the database, on the wire and in the builder; validated by one
 * schema at every entry, unknown fields refused.
 */
export interface ReportDesign {
  readonly schemaVersion: 2;
  readonly data: DesignData;
  readonly theme: DesignTheme;
  readonly motion: DesignMotion;
  /** 1 to 40. */
  readonly pages: readonly DesignPage[];
}
