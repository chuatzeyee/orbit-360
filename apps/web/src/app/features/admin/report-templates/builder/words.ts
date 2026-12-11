import { can } from '../../../../core/backend/capabilities';
import type {
  AnonymityVariant,
  BlockEntrance,
  Calculation,
  DesignBodyFace,
  DesignCorners,
  DesignDisplayFace,
  DesignLines,
  DesignMergeField,
  DesignTypeScale,
  FigureType,
  HeadingLevel,
  HeadingSize,
  KeyVariant,
  MotionPace,
  PageAlign,
  PageFieldRole,
  PageNumberFormat,
  PageShowWhen,
  PageTransition,
  PaletteRole,
  QueryRowSource,
  QuerySeriesKind,
  QuerySortBy,
  RaterGroupType,
  RepeatOver,
  RepeatWhenNone,
  ReportExample,
  SeparatorStyle,
  SpacerSize,
  StartingDesign,
  StoredDesignBlockKind,
  TableStyle,
  WhoRespondedStyle,
} from '@orbit360/contract';

// Every word of the report builder: plain British English, no dash used as
// punctuation, no middle dot, no full stop on a label line, and no figure
// called anything but an average. words.spec.ts holds the file to that.

export const BUILDER = {
  back: 'Report templates',
  nameLabel: 'Name of the template',
  undo: 'Undo',
  redo: 'Redo',
  theme: 'Theme',
  preview: 'Preview',
  save: 'Save draft',
  saving: 'Saving',
  saved: 'Saved',
  unsaved: 'Unsaved changes',
  publish: 'Publish',
  startDraft: 'Start a new draft',
  readOnly: 'Read only',
  pages: 'Pages',
  addPage: 'Add page',
  pageMenu: 'More for this page',
  moveUp: 'Move up',
  moveDown: 'Move down',
  duplicate: 'Duplicate',
  remove: 'Delete',
  addBlock: 'Add block',
  searchBlocks: 'Search blocks',
  noBlockFound: 'No block has that name',
  playPage: 'Play entrances',
  emptyPage: 'This page is empty',
  emptyPageNext: 'Add a block to begin',
  notInReport: 'These results leave this page out of the report',
  notDrawn: 'Not drawn with these results',
  inspector: 'Settings',
  pageSettings: 'Page',
  content: 'Content',
  query: 'Query',
  look: 'Look',
  motion: 'Motion',
  position: 'Position',
  column: 'Column',
  span: 'Width',
  earlier: 'Earlier',
  later: 'Later',
  problems: 'Problems',
  noProblems: 'Nothing to put right',
  /** After publication: where the new version is chosen. A workspace of the platform fixes a cycle's template once it starts. */
  chooseIt: can('templateChangeAfterStart')
    ? 'Choose it for a cycle on the cycle’s overview'
    : 'Choose it on a draft cycle’s overview',
  results: 'Results',
  sample: 'Example results',
  run: 'A closed cycle',
  chooseRun: 'Choose a cycle',
  choosePerson: 'Choose a person',
  noRuns: 'No closed cycle with results yet',
  narrow: 'The builder needs a wider screen',
  narrowNext: 'Open this page on a screen at least 900 pixels wide to edit the design. Its pages are listed below.',
  withheldFact:
    'A result that is not shown is always drawn the same way. No setting changes it.',
} as const;

export const BLOCK_KINDS: Readonly<Record<StoredDesignBlockKind, string>> = {
  HEADING: 'Heading',
  RICH_TEXT: 'Text',
  TABLE: 'Table',
  FIGURE: 'Figure',
  BIG_NUMBER: 'Big number',
  SEPARATOR: 'Separator',
  SPACER: 'Space',
  COMMENTS: 'Comments',
  WHO_RESPONDED: 'Who responded',
  ANONYMITY: 'Anonymity',
  PAGE_NUMBER: 'Page number',
  COPYRIGHT: 'Copyright line',
  FACTS: 'Facts',
  KEY: 'Key',
  MARK: 'Ring of pages',
};

/** What each kind shows, in one line, for the list of blocks to add. */
export const BLOCK_PURPOSES: Readonly<Record<StoredDesignBlockKind, string>> = {
  HEADING: 'A title, a section head or a small label',
  RICH_TEXT: 'Your own words, with facts of the report inside them',
  TABLE: 'Rows of averages you choose, in columns',
  FIGURE: 'Bars, a dot plot, a tally or a ring',
  BIG_NUMBER: 'One average, set large',
  SEPARATOR: 'A line across the page',
  SPACER: 'Empty room between blocks',
  COMMENTS: 'Comments by question and by group, never pooled',
  WHO_RESPONDED: 'How many responded in each group',
  ANONYMITY: 'How anonymity works, in fixed words',
  PAGE_NUMBER: 'The number of the page',
  COPYRIGHT: 'The copyright line of the report',
  FACTS: 'The cycle, the date and other facts as a list',
  KEY: 'The scale, the marks or the bands explained',
  MARK: 'A ring with a tick for every page',
};

export const GROUPS: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'Self',
  MANAGER: 'Manager',
  PEER: 'Peers',
  DIRECT_REPORT: 'Direct reports',
};

export const ROW_SOURCES: Readonly<Record<QueryRowSource, string>> = {
  OVERALL: 'The whole report',
  SECTIONS: 'Sections',
  QUESTIONS: 'Questions',
  RATER_GROUPS: 'Rater groups',
  ITEMS: 'Chosen sections and questions',
  SCALE_VALUES: 'Each value of the scale',
  SUBJECT: 'What this page is about',
};

export const SERIES: Readonly<Record<QuerySeriesKind, string>> = {
  NONE: 'One column',
  ALL_OTHERS: 'All others together',
  SELF_AND_OTHERS: 'Self against others',
  RATER_GROUPS: 'Each rater group',
};

export const CALCULATIONS: Readonly<Record<Calculation, string>> = {
  MEAN: 'Average',
  MEAN_OF_OTHERS: 'Average of others',
  SELF: 'Self rating',
  GAP: 'Gap between self and others',
  LOWEST_GROUP: 'Lowest group',
  HIGHEST_GROUP: 'Highest group',
  GROUP_SPREAD: 'Spread between groups',
  RESPONSE_COUNT: 'Number of responses',
  SHARE_OF_SCALE: 'Average as a share of the scale',
  SHARE_OF_RATINGS: 'Share of ratings',
};

export const SORTS: Readonly<Record<QuerySortBy, string>> = {
  AS_DEFINED: 'As the questionnaire has them',
  VALUE: 'By the figure',
  NAME: 'By name',
};

export const ENTRANCES: Readonly<Record<BlockEntrance, string>> = {
  RISE: 'Rise',
  FADE: 'Fade',
  WORDS: 'Word by word',
  TICKS: 'Ticks',
  DRAW: 'Draw',
  COUNT_UP: 'Count up',
  BARS_GROW: 'Grow',
  NONE: 'None',
};

export const TRANSITIONS: Readonly<Record<PageTransition, string>> = {
  RISE: 'Rise',
  WIPE: 'Wipe',
  SPLIT: 'Split',
  CUT: 'Cut',
};

export const FIELD_ROLES: Readonly<Record<PageFieldRole, string>> = {
  PAPER: 'Paper',
  RAISED: 'Raised',
  TINT: 'Tint',
  DEEP: 'Deep',
  ACCENT: 'Accent',
};

export const ALIGNS: Readonly<Record<PageAlign, string>> = {
  TOP: 'Top',
  CENTRE: 'Centre',
  STORY: 'Story',
};

export const SHOW_WHENS: Readonly<Record<PageShowWhen, string>> = {
  ALWAYS: 'Always',
  HAS_RATINGS: 'When there are ratings to show',
  HAS_COMMENTS: 'When there are comments to show',
};

export const REPEATS: Readonly<Record<RepeatOver, string>> = {
  SECTION: 'Each section',
  QUESTION_WITH_COMMENTS: 'Each question with comments',
  RATER_GROUP: 'Each rater group',
};

export const WHEN_NONES: Readonly<Record<RepeatWhenNone, string>> = {
  SKIP: 'Leave the page out',
  ONE_PAGE_SAYING_SO: 'Show one page that says so',
};

export const HEADING_LEVELS: Readonly<Record<HeadingLevel, string>> = {
  TITLE: 'Title of the page',
  SECTION: 'Section head',
  LABEL: 'Small label',
};

export const HEADING_SIZES: Readonly<Record<HeadingSize, string>> = {
  XL: 'Extra large',
  L: 'Large',
  M: 'Medium',
};

export const TABLE_STYLES: Readonly<Record<TableStyle, string>> = {
  ROWS: 'Rows',
  CARDS: 'Cards',
  INLINE_BARS: 'Rows with bars',
};

export const FIGURE_TYPES: Readonly<Record<FigureType, string>> = {
  BARS: 'Bars',
  DOT_PLOT: 'Dot plot',
  TALLY: 'Tally',
  RING: 'Ring',
};

export const SEPARATOR_STYLES: Readonly<Record<SeparatorStyle, string>> = {
  SOLID: 'Solid',
  DASHED: 'Dashed',
  DOTTED: 'Dotted',
  DOUBLE: 'Double',
  TICKS: 'Ticks',
  FADE: 'Fading',
};

export const SPACER_SIZES: Readonly<Record<SpacerSize, string>> = {
  S: 'Small',
  M: 'Medium',
  L: 'Large',
  XL: 'Extra large',
};

export const WHO_STYLES: Readonly<Record<WhoRespondedStyle, string>> = {
  TABLE: 'Table',
  ORBIT: 'Rings',
};

export const ANONYMITY_VARIANTS: Readonly<Record<AnonymityVariant, string>> = {
  ACCOUNT: 'How anonymity works',
  NOTICE: 'Notice of groups not shown',
};

export const KEY_VARIANTS: Readonly<Record<KeyVariant, string>> = {
  SCALE: 'The scale',
  MARKS: 'Self and others',
  BANDS: 'Bands',
};

export const PAGE_NUMBER_FORMATS: Readonly<Record<PageNumberFormat, string>> = {
  N: 'Number alone',
  N_OF_M: 'Number of how many',
};

export const MERGE_FIELDS: Readonly<Record<DesignMergeField, string>> = {
  RATEE_NAME: 'Name of the person',
  JOB_TITLE: 'Job title',
  DIVISION: 'Division',
  RUN_NAME: 'Name of the cycle',
  CLOSED_ON: 'Date the cycle closed',
  REPORT_LINE: 'Line about the report',
  SUBJECT: 'What this page is about',
  SUBJECT_TEXT: 'The question in full',
  RESPONDENTS_SHOWN: 'Number of respondents shown',
  GROUP_RESPONSES: 'Responses of the group',
  COMMENTS_SHOWN: 'Number of comments shown',
};

/** The label a new fact starts with: a word or two, never the name of the field again. */
export const FACT_LABELS: Readonly<Record<DesignMergeField, string>> = {
  RATEE_NAME: 'Name',
  JOB_TITLE: 'Role',
  DIVISION: 'Division',
  RUN_NAME: 'Cycle',
  CLOSED_ON: 'Closed',
  REPORT_LINE: 'Report',
  SUBJECT: 'About',
  SUBJECT_TEXT: 'Question',
  RESPONDENTS_SHOWN: 'Respondents',
  GROUP_RESPONSES: 'Responses',
  COMMENTS_SHOWN: 'Comments',
};

export const PALETTE_ROLES_WORDS: Readonly<Record<PaletteRole, string>> = {
  paper: 'Paper',
  raised: 'Raised',
  tint: 'Tint',
  deep: 'Deep',
  accent: 'Accent',
  text: 'Text',
  onDeep: 'Text on deep',
  onAccent: 'Text on accent',
  markOthers: 'Mark of others',
  markSelf: 'Mark of self',
};

export const FACES: Readonly<
  Record<DesignDisplayFace | DesignBodyFace, string>
> = {
  FRAUNCES: 'Fraunces',
  GOOGLE_SANS: 'Google Sans',
  IBM_PLEX_SANS: 'IBM Plex Sans',
};

export const SCALES: Readonly<Record<DesignTypeScale, string>> = {
  COMPACT: 'Compact',
  REGULAR: 'Regular',
  LARGE: 'Large',
};

export const CORNERS: Readonly<Record<DesignCorners, string>> = {
  SQUARE: 'Square',
  SOFT: 'Soft',
  ROUND: 'Round',
};

export const LINES: Readonly<Record<DesignLines, string>> = {
  HAIR: 'Hairline',
  REGULAR: 'Regular',
  BOLD: 'Bold',
};

export const PACES: Readonly<Record<MotionPace, string>> = {
  CALM: 'Calm',
  REGULAR: 'Regular',
  BRISK: 'Brisk',
};

export const STARTS: Readonly<
  Record<StartingDesign, { readonly name: string; readonly about: string }>
> = {
  REEL: {
    name: 'Reel',
    about: 'The full report in motion, a page for every section',
  },
  STANDARD: {
    name: 'Standard',
    about: 'The classic report, set out as pages',
  },
  BLANK: {
    name: 'Blank',
    about: 'A title page and the account of anonymity',
  },
};

/** "1 problem", "3 problems". */
export function problemsWords(count: number): string {
  return `${count} ${count === 1 ? 'problem' : 'problems'}`;
}

/** "Page 2 of 5". */
export const pageWords = (index: number, pages: number): string =>
  `Page ${index + 1} of ${pages}`;

/** Each set of example results, by what it shows. Nobody in an example has a name. */
export const EXAMPLES: Readonly<Record<ReportExample, string>> = {
  FIVE_SECTIONS: 'Example: a survey of five sections',
  EIGHT_SECTIONS: 'Example: a long survey of eight sections',
  CYCLE_A: 'Example: a cycle with too few peers to show',
  CYCLE_B: 'Example: a cycle with a question left unanswered',
  TWO_SCALES: 'Example: a survey with two scales',
};
