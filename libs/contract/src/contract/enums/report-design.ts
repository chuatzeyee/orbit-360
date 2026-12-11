/**
 * Orbit wire contract: enumerations of a report design, schema version 2 of
 * a report template's definition. Re-exported by enums.ts, whose comment
 * gives the rules every enumeration follows. Every list here is held inside
 * a design, never in a column, and is closed: a design chooses from these
 * and types nothing of its own.
 */

/** A guard for one closed list: a text that is one of its values. */
function guardOf<const T extends readonly string[]>(
  values: T,
): (value: unknown) => value is T[number] {
  return (value: unknown): value is T[number] =>
    typeof value === 'string' && values.includes(value);
}

/** Kind of a block of a design. `STATEMENT` is written only by the resolver and is never stored. */
export const DESIGN_BLOCK_KINDS = [
  'HEADING',
  'RICH_TEXT',
  'TABLE',
  'FIGURE',
  'BIG_NUMBER',
  'SEPARATOR',
  'SPACER',
  'COMMENTS',
  'WHO_RESPONDED',
  'ANONYMITY',
  'PAGE_NUMBER',
  'COPYRIGHT',
  'FACTS',
  'KEY',
  'MARK',
  'STATEMENT',
] as const;
export type DesignBlockKind = (typeof DESIGN_BLOCK_KINDS)[number];
export const isDesignBlockKind = guardOf(DESIGN_BLOCK_KINDS);

/** What a heading is: the title of its page, the head of a part of it, or a small label. */
export const HEADING_LEVELS = ['TITLE', 'SECTION', 'LABEL'] as const;
export type HeadingLevel = (typeof HEADING_LEVELS)[number];
export const isHeadingLevel = guardOf(HEADING_LEVELS);

/** The size a heading is set at. */
export const HEADING_SIZES = ['XL', 'L', 'M'] as const;
export type HeadingSize = (typeof HEADING_SIZES)[number];
export const isHeadingSize = guardOf(HEADING_SIZES);

/** How a table is drawn: plain rows, a card a row, or rows with a bar inside each. */
export const TABLE_STYLES = ['ROWS', 'CARDS', 'INLINE_BARS'] as const;
export type TableStyle = (typeof TABLE_STYLES)[number];
export const isTableStyle = guardOf(TABLE_STYLES);

/** The type of a figure: horizontal bars, a dot plot with the self marker, a tally of ticks, a ring. */
export const FIGURE_TYPES = ['BARS', 'DOT_PLOT', 'TALLY', 'RING'] as const;
export type FigureType = (typeof FIGURE_TYPES)[number];
export const isFigureType = guardOf(FIGURE_TYPES);

export const SEPARATOR_STYLES = [
  'SOLID',
  'DASHED',
  'DOTTED',
  'DOUBLE',
  'TICKS',
  'FADE',
] as const;
export type SeparatorStyle = (typeof SEPARATOR_STYLES)[number];
export const isSeparatorStyle = guardOf(SEPARATOR_STYLES);

export const SPACER_SIZES = ['S', 'M', 'L', 'XL'] as const;
export type SpacerSize = (typeof SPACER_SIZES)[number];
export const isSpacerSize = guardOf(SPACER_SIZES);

/** Who responded as a table, or as the rings of the cover. */
export const WHO_RESPONDED_STYLES = ['TABLE', 'ORBIT'] as const;
export type WhoRespondedStyle = (typeof WHO_RESPONDED_STYLES)[number];
export const isWhoRespondedStyle = guardOf(WHO_RESPONDED_STYLES);

/** The account of how anonymity works, or the notice naming the groups not shown. The wording is never a design's. */
export const ANONYMITY_VARIANTS = ['ACCOUNT', 'NOTICE'] as const;
export type AnonymityVariant = (typeof ANONYMITY_VARIANTS)[number];
export const isAnonymityVariant = guardOf(ANONYMITY_VARIANTS);

export const PAGE_NUMBER_FORMATS = ['N', 'N_OF_M'] as const;
export type PageNumberFormat = (typeof PAGE_NUMBER_FORMATS)[number];
export const isPageNumberFormat = guardOf(PAGE_NUMBER_FORMATS);

/** A key: the scale with its end labels, the marks of others and self, or a band scheme's legend. */
export const KEY_VARIANTS = ['SCALE', 'MARKS', 'BANDS'] as const;
export type KeyVariant = (typeof KEY_VARIANTS)[number];
export const isKeyVariant = guardOf(KEY_VARIANTS);

/** A decorative mark: the ring of the design's pages. */
export const MARK_VARIANTS = ['PAGES_RING'] as const;
export type MarkVariant = (typeof MARK_VARIANTS)[number];
export const isMarkVariant = guardOf(MARK_VARIANTS);

/**
 * What a heading, a fact or a field of rich text may stand for. The three
 * with a count (`RESPONDENTS_SHOWN`, `GROUP_RESPONSES`, `COMMENTS_SHOWN`)
 * are read from released cells like any figure, and print the fixed words
 * where the count is withheld.
 */
export const DESIGN_MERGE_FIELDS = [
  'RATEE_NAME',
  'JOB_TITLE',
  'DIVISION',
  'RUN_NAME',
  'CLOSED_ON',
  'REPORT_LINE',
  'SUBJECT',
  'SUBJECT_TEXT',
  'RESPONDENTS_SHOWN',
  'GROUP_RESPONSES',
  'COMMENTS_SHOWN',
] as const;
export type DesignMergeField = (typeof DESIGN_MERGE_FIELDS)[number];
export const isDesignMergeField = guardOf(DESIGN_MERGE_FIELDS);

/** The five surfaces a page may stand on: today's paper, white, lavender, ink and royal. */
export const PAGE_FIELD_ROLES = [
  'PAPER',
  'RAISED',
  'TINT',
  'DEEP',
  'ACCENT',
] as const;
export type PageFieldRole = (typeof PAGE_FIELD_ROLES)[number];
export const isPageFieldRole = guardOf(PAGE_FIELD_ROLES);

/** Where a page's content is anchored. `STORY` is the narrative anchor, `TOP` the data anchor. */
export const PAGE_ALIGNS = ['TOP', 'CENTRE', 'STORY'] as const;
export type PageAlign = (typeof PAGE_ALIGNS)[number];
export const isPageAlign = guardOf(PAGE_ALIGNS);

export const PAGE_TRANSITIONS = ['RISE', 'WIPE', 'SPLIT', 'CUT'] as const;
export type PageTransition = (typeof PAGE_TRANSITIONS)[number];
export const isPageTransition = guardOf(PAGE_TRANSITIONS);

/** When a page is in the report at all. */
export const PAGE_SHOW_WHENS = [
  'ALWAYS',
  'HAS_RATINGS',
  'HAS_COMMENTS',
] as const;
export type PageShowWhen = (typeof PAGE_SHOW_WHENS)[number];
export const isPageShowWhen = guardOf(PAGE_SHOW_WHENS);

/** What a page or a block repeats over. */
export const REPEAT_OVERS = [
  'SECTION',
  'QUESTION_WITH_COMMENTS',
  'RATER_GROUP',
] as const;
export type RepeatOver = (typeof REPEAT_OVERS)[number];
export const isRepeatOver = guardOf(REPEAT_OVERS);

/** What a repeating page does where there is nothing to repeat over. */
export const REPEAT_WHEN_NONES = ['SKIP', 'ONE_PAGE_SAYING_SO'] as const;
export type RepeatWhenNone = (typeof REPEAT_WHEN_NONES)[number];
export const isRepeatWhenNone = guardOf(REPEAT_WHEN_NONES);

/** Where the rows of a query come from. */
export const QUERY_ROW_SOURCES = [
  'OVERALL',
  'SECTIONS',
  'QUESTIONS',
  'RATER_GROUPS',
  'ITEMS',
  'SCALE_VALUES',
  'SUBJECT',
] as const;
export type QueryRowSource = (typeof QUERY_ROW_SOURCES)[number];
export const isQueryRowSource = guardOf(QUERY_ROW_SOURCES);

/** The columns of a query: none of its own, all others together, self beside others, or a column a rater group. */
export const QUERY_SERIES_KINDS = [
  'NONE',
  'ALL_OTHERS',
  'SELF_AND_OTHERS',
  'RATER_GROUPS',
] as const;
export type QuerySeriesKind = (typeof QUERY_SERIES_KINDS)[number];
export const isQuerySeriesKind = guardOf(QUERY_SERIES_KINDS);

/** What a query works out. Each reads released cells only. */
export const CALCULATIONS = [
  'MEAN',
  'MEAN_OF_OTHERS',
  'SELF',
  'GAP',
  'LOWEST_GROUP',
  'HIGHEST_GROUP',
  'GROUP_SPREAD',
  'RESPONSE_COUNT',
  'SHARE_OF_SCALE',
  'SHARE_OF_RATINGS',
] as const;
export type Calculation = (typeof CALCULATIONS)[number];
export const isCalculation = guardOf(CALCULATIONS);

export const QUERY_PICKS = ['ALL', 'TOP', 'BOTTOM'] as const;
export type QueryPick = (typeof QUERY_PICKS)[number];
export const isQueryPick = guardOf(QUERY_PICKS);

/** Every row, or only those whose gap between self and others is at the design's threshold. */
export const QUERY_ONLYS = ['ALL', 'GAPS_AT_THRESHOLD'] as const;
export type QueryOnly = (typeof QUERY_ONLYS)[number];
export const isQueryOnly = guardOf(QUERY_ONLYS);

export const QUERY_SORT_BYS = ['AS_DEFINED', 'VALUE', 'NAME'] as const;
export type QuerySortBy = (typeof QUERY_SORT_BYS)[number];
export const isQuerySortBy = guardOf(QUERY_SORT_BYS);

export const QUERY_SORT_DIRECTIONS = ['ASC', 'DESC'] as const;
export type QuerySortDirection = (typeof QUERY_SORT_DIRECTIONS)[number];
export const isQuerySortDirection = guardOf(QUERY_SORT_DIRECTIONS);

export const QUERY_FORMATS = ['NUMBER', 'PERCENT'] as const;
export type QueryFormat = (typeof QUERY_FORMATS)[number];
export const isQueryFormat = guardOf(QUERY_FORMATS);

/** `ORBIT` writes no colour and keeps the product's tokens; the others are fixed sets with a light and a dark half. */
export const PALETTE_PRESETS = [
  'ORBIT',
  'INK',
  'PAPER',
  'MEADOW',
  'EMBER',
] as const;
export type PalettePreset = (typeof PALETTE_PRESETS)[number];
export const isPalettePreset = guardOf(PALETTE_PRESETS);

/**
 * The faces a design may set its titles in: only those the product ships. `FRAUNCES` is
 * the product's serif under the name it was first stored by: a build given the licensed
 * Canela files draws that, any other draws Fraunces. The value stays, so stored designs
 * stay valid.
 */
export const DESIGN_DISPLAY_FACES = [
  'FRAUNCES',
  'GOOGLE_SANS',
  'IBM_PLEX_SANS',
] as const;
export type DesignDisplayFace = (typeof DESIGN_DISPLAY_FACES)[number];
export const isDesignDisplayFace = guardOf(DESIGN_DISPLAY_FACES);

/** The faces a design may set its text in. */
export const DESIGN_BODY_FACES = ['GOOGLE_SANS', 'IBM_PLEX_SANS'] as const;
export type DesignBodyFace = (typeof DESIGN_BODY_FACES)[number];
export const isDesignBodyFace = guardOf(DESIGN_BODY_FACES);

export const DESIGN_TYPE_SCALES = ['COMPACT', 'REGULAR', 'LARGE'] as const;
export type DesignTypeScale = (typeof DESIGN_TYPE_SCALES)[number];
export const isDesignTypeScale = guardOf(DESIGN_TYPE_SCALES);

export const DESIGN_CORNERS = ['SQUARE', 'SOFT', 'ROUND'] as const;
export type DesignCorners = (typeof DESIGN_CORNERS)[number];
export const isDesignCorners = guardOf(DESIGN_CORNERS);

export const DESIGN_LINES = ['HAIR', 'REGULAR', 'BOLD'] as const;
export type DesignLines = (typeof DESIGN_LINES)[number];
export const isDesignLines = guardOf(DESIGN_LINES);

export const MOTION_PACES = ['CALM', 'REGULAR', 'BRISK'] as const;
export type MotionPace = (typeof MOTION_PACES)[number];
export const isMotionPace = guardOf(MOTION_PACES);

/** How a block comes on to its page. Reduced motion is always honoured, whatever is chosen. */
export const BLOCK_ENTRANCES = [
  'RISE',
  'FADE',
  'WORDS',
  'TICKS',
  'DRAW',
  'COUNT_UP',
  'BARS_GROW',
  'NONE',
] as const;
export type BlockEntrance = (typeof BLOCK_ENTRANCES)[number];
export const isBlockEntrance = guardOf(BLOCK_ENTRANCES);

/**
 * Where a block stands, up and down. `TOP`, `MIDDLE` and `BOTTOM` are its place in its row, beside a taller neighbour;
 * `FOOT` pins it, and every block after it, to the foot of the page.
 */
export const BLOCK_STANDS = ['TOP', 'MIDDLE', 'BOTTOM', 'FOOT'] as const;
export type BlockStand = (typeof BLOCK_STANDS)[number];
export const isBlockStand = guardOf(BLOCK_STANDS);

/** The designs a new template may start from. */
export const STARTING_DESIGNS = ['REEL', 'STANDARD', 'BLANK'] as const;
export type StartingDesign = (typeof STARTING_DESIGNS)[number];
export const isStartingDesign = guardOf(STARTING_DESIGNS);
