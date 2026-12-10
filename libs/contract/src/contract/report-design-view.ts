/**
 * Orbit wire contract: a design resolved against one report, which is what
 * every renderer draws (the reel, the web view and print alike).
 *
 * It is worked out from the released cells of the report and from nothing
 * else. Every figure is text, rounded once; a number that is not text only
 * places a mark (`at`, from 0 to 1). A result that is withheld is a marker
 * with its minimum where it has one, and no view here gives a marker a
 * place for a figure, a count or a comment, or a setting for how it is
 * drawn.
 */
import type {
  AnonymityVariant,
  BlockEntrance,
  BlockStand,
  DesignBodyFace,
  DesignDisplayFace,
  FigureType,
  HeadingLevel,
  HeadingSize,
  KeyVariant,
  MarkVariant,
  PageAlign,
  PageFieldRole,
  PageTransition,
  PalettePreset,
  RaterGroupType,
  SeparatorStyle,
  SpacerSize,
  TableStyle,
  WhoRespondedStyle,
} from './enums';
import type { HexColour } from './report-design-theme';
import type {
  AnonymityAccountLineView,
  BandSetLegendView,
  BandView,
} from './report-layout';
import type { RichTextDocument } from './site-settings';

// ─── Cells ──────────────────────────────────────────────────────────────────

/** A result that is shown: its text, where its mark stands, and the words that go with it. */
export interface DesignCellShown {
  readonly outcome: 'RELEASED';
  readonly text: string;
  /** Where a mark for it stands on its scale, from 0 to 1; `null` where it has no place on one. */
  readonly at: number | null;
  /** The words beside the figure: the group a lowest or highest figure is of, the direction of a gap. */
  readonly label: string | null;
  readonly band: BandView | null;
}

/** A result that is not shown. The minimum is the only number it carries, and only where one minimum explains it. */
export interface DesignCellWithheld {
  readonly outcome: 'WITHHELD';
  readonly minimum: number | null;
}

/** A result that does not exist and is not withheld: no rating was given. Never a nought. */
export interface DesignCellNone {
  readonly outcome: 'NO_ANSWER';
}

export type DesignCellView =
  | DesignCellShown
  | DesignCellWithheld
  | DesignCellNone;

// ─── Colours ────────────────────────────────────────────────────────────────

/** Every colour drawn on one surface, each checked against it before the design could be published. */
export interface FieldColours {
  readonly background: HexColour;
  readonly ink: HexColour;
  readonly inkQuiet: HexColour;
  readonly inkFaint: HexColour;
  readonly line: HexColour;
  readonly lineStrong: HexColour;
  readonly panel: HexColour;
  readonly hover: HexColour;
  readonly markOthers: HexColour;
  readonly markSelf: HexColour;
}

/** The colours of a surface in both colour schemes; no dark half pins the report to the light one. */
export interface FieldColourScheme {
  readonly light: FieldColours;
  readonly dark: FieldColours | null;
}

export interface ResolvedTheme {
  readonly preset: PalettePreset;
  /** The five surfaces as colours; `null` under `ORBIT` with no colours of its own, where the product's tokens stand. */
  readonly surfaces: Readonly<Record<PageFieldRole, FieldColourScheme>> | null;
  readonly display: DesignDisplayFace;
  readonly body: DesignBodyFace;
  /** The multiplier on the type tokens. */
  readonly scale: number;
  readonly cornerPx: number;
  readonly linePx: number;
  /** The multiplier on the stage's durations and staggers. */
  readonly pace: number;
}

/** What a resolved page stands on. */
export interface ResolvedField {
  readonly role: PageFieldRole | 'CUSTOM';
  /** The page's own pair as colours; `null` for a role, whose colours are the theme's. */
  readonly colours: FieldColourScheme | null;
}

// ─── Blocks ─────────────────────────────────────────────────────────────────

export interface BlockMotionView {
  readonly entrance: BlockEntrance;
  readonly order: number;
  readonly delayMs: number;
  readonly durationMs: number | null;
}

interface BlockViewBase<Kind extends string> {
  /** The stored block's id; a repeated block's has its place after it. */
  readonly id: string;
  readonly kind: Kind;
  readonly col: number;
  readonly span: number;
  /** The row the grid's flow puts it in, from 0. */
  readonly row: number;
  readonly motion: BlockMotionView;
  /** The key it travels by between neighbouring pages; `null` for none. */
  readonly carry: string | null;
  /** Where the design says it stands up and down; absent where the design does not say. */
  readonly stand?: BlockStand;
}

export interface HeadingView extends BlockViewBase<'HEADING'> {
  readonly text: string;
  readonly level: HeadingLevel;
  readonly size: HeadingSize;
}

export interface RichTextView extends BlockViewBase<'RICH_TEXT'> {
  /** The document with every field replaced by its text. */
  readonly doc: RichTextDocument;
}

export interface DataColumnView {
  readonly key: string;
  readonly label: string;
}

/** One count of a choice question: an option and one group's released count of it. */
export interface ChoiceTallyView {
  readonly raterGroupType: RaterGroupType;
  readonly label: string;
  readonly cell: DesignCellView;
}

export interface ChoiceOptionView {
  readonly label: string;
  readonly tallies: readonly ChoiceTallyView[];
}

export interface DataRowView {
  readonly key: string;
  readonly name: string;
  /** The words under the name: a question's text. */
  readonly detail: string | null;
  /** One for each column, in order. */
  readonly cells: readonly DesignCellView[];
  /** The options of a choice question, which has no figure; `null` for every other row. */
  readonly choices: readonly ChoiceOptionView[] | null;
  /** The report's sentence about the row, where the query makes one. */
  readonly sentence: string | null;
  /** The key the row's name travels by to its subject's page. */
  readonly carry: string | null;
  /** The key of the page about this row's subject, to open it; `null` where there is none. */
  readonly page: string | null;
}

/** The ends of the scale the rows are on. */
export interface DataScaleView {
  readonly min: number;
  readonly max: number;
  readonly minLabel: string | null;
  readonly maxLabel: string | null;
  /** "out of 5". */
  readonly words: string;
}

interface DataView {
  readonly columns: readonly DataColumnView[];
  readonly rows: readonly DataRowView[];
  readonly scale: DataScaleView | null;
  /** The report's line over the rows, where the query has one to say; `null` otherwise. */
  readonly caption: string | null;
  /** The one sentence where there is no row to show; `null` otherwise. Never drawn from a withheld cell. */
  readonly note: string | null;
}

export interface TableView extends BlockViewBase<'TABLE'>, DataView {
  readonly style: TableStyle;
  readonly headers: boolean;
}

export interface FigureView extends BlockViewBase<'FIGURE'>, DataView {
  readonly type: FigureType;
}

export interface BigNumberView extends BlockViewBase<'BIG_NUMBER'> {
  readonly label: string;
  readonly cell: DesignCellView;
  readonly countUp: boolean;
  readonly scaleWords: string | null;
  readonly sentences: readonly string[];
}

export interface SeparatorView extends BlockViewBase<'SEPARATOR'> {
  readonly style: SeparatorStyle;
}

export interface SpacerView extends BlockViewBase<'SPACER'> {
  readonly size: SpacerSize;
}

/** One group's comments on one question: released, or one of the two markers. Never pooled with another group's. */
export type CommentsGroupView =
  | {
      readonly raterGroupType: RaterGroupType;
      readonly label: string;
      readonly outcome: 'RELEASED';
      /** Whom an identified group's comments are from; always `null` for an anonymous group. */
      readonly by: string | null;
      readonly comments: readonly string[];
    }
  | {
      readonly raterGroupType: RaterGroupType;
      readonly label: string;
      readonly outcome: 'WITHHELD';
      readonly minimum: number | null;
    }
  | {
      readonly raterGroupType: RaterGroupType;
      readonly label: string;
      readonly outcome: 'NO_ANSWER';
    };

export interface CommentsQuestionView {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly section: string;
  readonly groups: readonly CommentsGroupView[];
}

export interface CommentsView extends BlockViewBase<'COMMENTS'> {
  readonly questions: readonly CommentsQuestionView[];
  /** The sentence that the design leaves some groups' comments out; `null` where it shows every group. */
  readonly leftOut: string | null;
  /** The sentence where no comment can be shown; `null` otherwise. */
  readonly empty: string | null;
}

export type WhoRespondedGroupView =
  | {
      readonly raterGroupType: RaterGroupType;
      readonly label: string;
      readonly outcome: 'SHOWN';
      /** The number of responses, as text. */
      readonly responses: string;
      /** The rater an identified group is attributed to; `null` for an anonymous group. */
      readonly by: string | null;
      /** The released comments of the group, as text, where the design asks and all are released; `null` otherwise. */
      readonly comments: string | null;
    }
  | {
      readonly raterGroupType: RaterGroupType;
      readonly label: string;
      readonly outcome: 'WITHHELD';
      readonly minimum: number;
    }
  | {
      readonly raterGroupType: RaterGroupType;
      readonly label: string;
      readonly outcome: 'NO_RESPONSE';
    };

export interface WhoRespondedView extends BlockViewBase<'WHO_RESPONDED'> {
  readonly style: WhoRespondedStyle;
  readonly groups: readonly WhoRespondedGroupView[];
  /** The responses of the groups shown, as text; `null` where none is shown. */
  readonly responsesShown: string | null;
  /** What the picture says in words. */
  readonly summary: string;
}

export interface AnonymityView extends BlockViewBase<'ANONYMITY'> {
  readonly variant: AnonymityVariant;
  /** The notice's heading; `null` for the account. */
  readonly heading: string | null;
  /** The account's lines, or the notice's one sentence. */
  readonly lines: readonly AnonymityAccountLineView[];
  /** "3 needed" on a notice whose groups share a minimum; `null` otherwise. */
  readonly needed: string | null;
}

export interface PageNumberView extends BlockViewBase<'PAGE_NUMBER'> {
  readonly text: string;
}

export interface CopyrightView extends BlockViewBase<'COPYRIGHT'> {
  /** The design's line; `null` for the site's, which the renderer holds. */
  readonly text: string | null;
}

export interface FactView {
  readonly label: string;
  readonly text: string;
}

export interface FactsView extends BlockViewBase<'FACTS'> {
  readonly facts: readonly FactView[];
}

export interface KeyView extends BlockViewBase<'KEY'> {
  readonly variant: KeyVariant;
  /** The scale's values, lowest first, and its ends; `null` for another key or where there is no scale. */
  readonly scale:
    | (DataScaleView & { readonly steps: readonly number[] })
    | null;
  /** The names of the marks; `self` is `null` where the cycle does not ask for one. */
  readonly marks: {
    readonly others: string;
    readonly self: string | null;
  } | null;
  readonly bandSets: readonly BandSetLegendView[];
}

export interface MarkTickView {
  readonly index: number;
  readonly chapter: number;
}

export interface MarkView extends BlockViewBase<'MARK'> {
  readonly variant: MarkVariant;
  /** One tick for each page of the resolved design. */
  readonly ticks: readonly MarkTickView[];
  readonly label: string;
  /** The lines in its middle, every field replaced by its text; a line that came to nothing is left out. */
  readonly lines: readonly string[];
}

/** The report's own sentence where a page has nothing it may show. Written by the resolver only. */
export interface StatementView extends BlockViewBase<'STATEMENT'> {
  readonly text: string;
}

/** One block of a resolved design. Narrow by `kind`. */
export type DesignBlockView =
  | HeadingView
  | RichTextView
  | TableView
  | FigureView
  | BigNumberView
  | SeparatorView
  | SpacerView
  | CommentsView
  | WhoRespondedView
  | AnonymityView
  | PageNumberView
  | CopyrightView
  | FactsView
  | KeyView
  | MarkView
  | StatementView;

// ─── Pages ──────────────────────────────────────────────────────────────────

export interface ResolvedPage {
  /** The page's key in the address: its id, with its place where it repeats (`section-2`, `comments-none`). */
  readonly key: string;
  /** The id of the design's page it was made from. */
  readonly pageId: string;
  /** From 0. */
  readonly index: number;
  /** Index into the design's chapters. */
  readonly chapter: number;
  readonly name: string;
  readonly field: ResolvedField;
  readonly align: PageAlign;
  readonly transition: PageTransition;
  readonly dwellMs: number;
  readonly auto: boolean;
  /** What a repeated page is about: a section's key, a question's identifier, a rater group; `null` otherwise. */
  readonly subject: string | null;
  readonly blocks: readonly DesignBlockView[];
}

export interface ResolvedChapter {
  /** Empty for a chapter with no name. */
  readonly name: string;
  /** The index of its first page. */
  readonly start: number;
  /** The index after its last page. */
  readonly end: number;
}

/** A design resolved against one report: what a renderer draws, and all it needs. */
export interface ResolvedDesign {
  readonly theme: ResolvedTheme;
  readonly chapters: readonly ResolvedChapter[];
  readonly pages: readonly ResolvedPage[];
}
