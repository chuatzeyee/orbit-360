import type {
  BandDirection,
  BandMeaning,
  BandShowing,
  ByRaterGroupLevel,
  CompetencyOrder,
  ItemLevel,
  OthersCombination,
  OverallRollUp,
  QuestionRollUp,
  QuestionType,
  RaterGroupType,
  ReportBlockKind,
  StrengthsSelection,
} from '@orbit360/contract';

// Every word of the report templates pages: plain British English, no dash
// used as punctuation, no middle dot, no full stop on a label line, and no figure called
// anything but an average.

/** Each kind of block by its name, which is also a new block's title. */
export const BLOCK_NAMES: Readonly<Record<ReportBlockKind, string>> = {
  HEAD: 'Head',
  SUMMARY: 'Summary',
  WITHHELD_NOTICE: 'Notice of groups not shown',
  HIGHLIGHTS: 'Highlights',
  WHO_RESPONDED: 'Who responded',
  ANONYMITY_ACCOUNT: 'How anonymity works in this report',
  OVERALL: 'Overall average',
  BY_COMPETENCY: 'By competency',
  BY_RATER_GROUP: 'By rater group',
  SPREAD: 'Spread of ratings',
  STRENGTHS_AND_AREAS: 'Strengths and areas to develop',
  SELF_AND_OTHERS: 'Self and others',
  QUESTION_BY_QUESTION: 'Question by question',
  COMMENTS: 'Comments',
  TEXT: 'Text',
  BAND_LEGEND: 'Band legend',
};

/** What each kind shows, in one sentence, for the list of blocks to add. */
export const BLOCK_PURPOSES: Readonly<Record<ReportBlockKind, string>> = {
  HEAD: 'The ratee, the cycle and the blocks below.',
  SUMMARY: 'The overall average, the self-rating and who is shown.',
  WITHHELD_NOTICE: 'Names the anonymous groups not shown at all.',
  HIGHLIGHTS: 'The highest and lowest, a hidden strength and a blind spot.',
  WHO_RESPONDED: 'How many responded in each group.',
  ANONYMITY_ACCOUNT: 'How anonymity works, in fixed words.',
  OVERALL: 'The overall average with its sentence.',
  BY_COMPETENCY: 'Each competency, others beside self.',
  BY_RATER_GROUP: 'Each group’s average by competency.',
  SPREAD: 'How the ratings spread across the scale.',
  STRENGTHS_AND_AREAS:
    'The highest and lowest averages, or those in chosen bands.',
  SELF_AND_OTHERS: 'Where self and others differ by the gap or more.',
  QUESTION_BY_QUESTION: 'Every question, with averages by group.',
  COMMENTS: 'Comments by group, never pooled.',
  TEXT: 'Your own words, shown exactly as written.',
  BAND_LEGEND: 'What each band means.',
};

export const GROUP_NAMES: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'Self',
  MANAGER: 'Manager',
  PEER: 'Peers',
  DIRECT_REPORT: 'Direct reports',
};

export const COMBINE_GROUPS: Readonly<Record<OthersCombination, string>> = {
  POOLED: 'Every rating counts once',
  GROUP_EQUAL: 'Each group weighted equally',
  GROUP_WEIGHTED: 'Groups weighted as set',
};

export const WITHIN_COMPETENCY: Readonly<Record<QuestionRollUp, string>> = {
  POOLED: 'Every rating counts once',
  QUESTION_MEAN: 'Mean of the question averages',
};

export const OVERALL_ROLL_UP: Readonly<Record<OverallRollUp, string>> = {
  SAME_AS_COMPETENCY: 'The same way, over every competency question',
  COMPETENCY_MEAN: 'Mean of the competency averages',
};

export const COMPETENCY_ORDERS: Readonly<Record<CompetencyOrder, string>> = {
  AS_DEFINED: 'As defined',
  BY_OTHERS_FIGURE: 'Highest others’ average first',
};

export const RATER_GROUP_LEVELS: Readonly<Record<ByRaterGroupLevel, string>> = {
  COMPETENCIES: 'Competencies',
  MAPS_AND_COMPETENCIES: 'Maps and their competencies',
  COMPETENCIES_AND_QUESTIONS: 'Competencies and their questions',
};

export const BAND_SHOWINGS: Readonly<Record<BandShowing, string>> = {
  FIGURES: 'Averages',
  BANDS: 'Bands',
  FIGURES_AND_BANDS: 'Averages and bands',
};

export const ITEM_LEVELS: Readonly<Record<ItemLevel, string>> = {
  COMPETENCY: 'Competencies',
  QUESTION: 'Questions on the main scale',
};

export const SELECTIONS: Readonly<Record<StrengthsSelection, string>> = {
  HIGHEST_AND_LOWEST: 'Highest and lowest averages',
  BY_BAND: 'By band',
};

export const BAND_DIRECTIONS: Readonly<Record<BandDirection, string>> = {
  HIGHER_IS_FAVOURABLE: 'Higher is more favourable',
  LOWER_IS_FAVOURABLE: 'Lower is more favourable',
};

export const BAND_MEANINGS: Readonly<Record<BandMeaning, string>> = {
  STRENGTH: 'A strength',
  AREA_TO_DEVELOP: 'An area to develop',
  NEITHER: 'Neither',
};

export const QUESTION_TYPES: Readonly<Record<QuestionType, string>> = {
  RATING: 'Rating',
  TEXT: 'Text',
  MCQ: 'Multiple choice',
};

/** The places of the editor, each a tab. */
export const PANELS = {
  BLOCKS: 'Blocks',
  FIGURES: 'How figures are worked out',
  COMPETENCIES: 'Competencies and maps',
  BANDS: 'Bands',
  LABELS: 'Group labels',
} as const;
export type Panel = keyof typeof PANELS;

export const TEMPLATES = {
  title: 'Report templates',
  lede: 'Choose what a report shows and how its averages are worked out',
  newTemplate: 'New template',
  nothingYet: 'No report templates yet',
  nothingYetNext: 'The standard report is used for every cycle.',
  loading: 'Loading report templates',
  loadingOne: 'Loading the template',
  tryAgain: 'Try again',
  standard: 'Standard report',
  standardNote: 'Read only',
  draftInProgress: 'Draft in progress',
  neverPublished: 'Not published yet',
  archived: 'Archived',
  forEverySurvey: 'For every survey',
  search: 'Search report templates',
  searchHint: 'Search by name',
  noMatch: 'No matches',
  save: 'Save draft',
  saved: 'Saved',
  unsaved: 'Unsaved changes',
  publish: 'Publish',
  startDraft: 'Start a new draft',
  copy: 'Make a copy',
  back: 'Back to report templates',
} as const;

/** "Version 3", "No version yet". */
export function versionWords(versionNumber: number | null): string {
  return versionNumber === null ? 'No version yet' : `Version ${versionNumber}`;
}

/** "1 cycle", "4 cycles", "No cycles". */
export function cyclesWords(count: number): string {
  if (count === 0) return 'No cycles';
  return `${count} ${count === 1 ? 'cycle' : 'cycles'}`;
}

/** "1 problem", "3 problems". */
export function problemsWords(count: number): string {
  return `${count} ${count === 1 ? 'problem' : 'problems'}`;
}
