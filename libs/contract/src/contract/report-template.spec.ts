import {
  ERROR_CODES,
  ERROR_STATUS,
  ID_PATTERN,
  type CombinedFigureView,
  type GroupFigureView,
  type OthersAverage,
  type RateeReportDetail,
} from './index';
import {
  isRblErrorCode,
  isRblOption,
  RBL_AGREED_OPTIONS,
  RBL_ERROR_CODES,
  RBL_ERROR_STATUS,
  RBL_LIMITS,
  RBL_OPTIONS,
  STANDARD_APPLIED_TEMPLATE,
  STANDARD_REPORT_TEMPLATE_ID,
  STANDARD_REPORT_TEMPLATE_NAME,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
  type RblOption,
  type ReportTemplateDefinition,
} from './report-template';

// The contract. The type-level cases below are
// proved by the compiler: `npx tsc --noEmit -p libs/contract/tsconfig.spec.json`
// fails if a `@ts-expect-error` line compiles, that is, if a withheld result
// is ever given a place for a figure.

/** `true` only where the two types are the same type. */
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type MustBeTrue<T extends true> = T;

// A withheld combined figure carries its outcome and nothing else.
export type WithheldCombinedHasOnlyItsOutcome = MustBeTrue<
  Equal<keyof Extract<CombinedFigureView, { outcome: 'WITHHELD' }>, 'outcome'>
>;
// A withheld group figure carries its group, outcome, reason and minimum: the
// minimum is the only number.
export type WithheldGroupHasNoFigure = MustBeTrue<
  Equal<
    keyof Extract<GroupFigureView, { outcome: 'WITHHELD' }>,
    'raterGroupType' | 'outcome' | 'reason' | 'minimum'
  >
>;
// The new fields are always sent: none of them is optional.
export type ReportFieldsAreRequired = MustBeTrue<
  Equal<
    Pick<RateeReportDetail, 'template' | 'layout'>,
    Required<Pick<RateeReportDetail, 'template' | 'layout'>>
  >
>;
export type OthersFieldsAreRequired = MustBeTrue<
  Equal<
    Pick<OthersAverage, 'basis' | 'excludedByTemplate'>,
    Required<Pick<OthersAverage, 'basis' | 'excludedByTemplate'>>
  >
>;

describe('a withheld result cannot carry a figure', () => {
  it('refuses, at compile time, a figure, a count or a band on a withheld marker', () => {
    const withheld: CombinedFigureView = { outcome: 'WITHHELD' };
    const noRating: CombinedFigureView = { outcome: 'NO_ANSWER' };
    const shown: CombinedFigureView = { outcome: 'RELEASED', text: '3.8', band: null };
    const groupWithheld: GroupFigureView = {
      raterGroupType: 'PEER',
      outcome: 'WITHHELD',
      reason: 'TOO_FEW_ANSWERS',
      minimum: 3,
    };

    // @ts-expect-error a withheld combined figure has no place for its text
    const withText: CombinedFigureView = { outcome: 'WITHHELD', text: '3.8' };
    // @ts-expect-error a figure with no rating has no place for a band
    const withBand: CombinedFigureView = { outcome: 'NO_ANSWER', band: null };
    const groupWithText: GroupFigureView = {
      raterGroupType: 'PEER',
      outcome: 'WITHHELD',
      reason: 'TOO_FEW_ANSWERS',
      minimum: 3,
      // @ts-expect-error a withheld group figure has no place for its text
      text: '3.8',
    };
    const groupWithCount: GroupFigureView = {
      raterGroupType: 'DIRECT_REPORT',
      outcome: 'WITHHELD',
      reason: 'TOO_FEW_RESPONSES',
      minimum: 3,
      // @ts-expect-error nor for a count of ratings
      ratingCount: 2,
    };
    // @ts-expect-error a shown combined figure must carry its text
    const shownWithoutText: CombinedFigureView = { outcome: 'RELEASED', band: null };

    expect([withheld, noRating, shown, groupWithheld]).toHaveLength(4);
    expect([withText, withBand, groupWithText, groupWithCount, shownWithoutText]).toHaveLength(5);
  });
});

describe('the standard template\'s fixed identifiers', () => {
  it('are well formed, different and never change', () => {
    expect(STANDARD_REPORT_TEMPLATE_ID).toMatch(ID_PATTERN);
    expect(STANDARD_REPORT_TEMPLATE_VERSION_ID).toMatch(ID_PATTERN);
    expect(STANDARD_REPORT_TEMPLATE_ID).not.toBe(STANDARD_REPORT_TEMPLATE_VERSION_ID);
    // The migration writes these literals; changing one here
    // would unbind every cycle from its template.
    expect(STANDARD_REPORT_TEMPLATE_ID).toBe('01400000-0000-4000-8000-000000000001');
    expect(STANDARD_REPORT_TEMPLATE_VERSION_ID).toBe('01400000-0000-4000-8000-000000000002');
    expect(STANDARD_REPORT_TEMPLATE_NAME).toBe('Standard report');
  });
});

describe('the template a report says it was built with', () => {
  it('carries the product\'s group names under the standard: no labels of its own', () => {
    expect(STANDARD_APPLIED_TEMPLATE.labels).toBeNull();
    expect(STANDARD_APPLIED_TEMPLATE.copyrightLine).toBeNull();
  });
});

describe('the options agreed so far', () => {
  it('are the standard template\'s and those adopted since', () => {
    expect([...RBL_AGREED_OPTIONS]).toEqual([
      // The standard's own.
      'POOLED',
      'SAME_AS_COMPETENCY',
      'NATIVE',
      // the mean of the groups' figures, others being all three groups.
      'GROUP_EQUAL',
      // own competencies, maps, short labels, the mean of question figures at equal weights.
      'OWN_COMPETENCIES',
      'QUESTION_MEAN',
      'MAPS',
      'SHORT_LABELS',
      // decimals, band sets, band-only display.
      'DECIMAL_PLACES',
      'BAND_SETS',
      'BAND_ONLY',
      // strengths and areas to develop by band.
      'BY_BAND',
      // a stricter minimum for figures (the separate comment minimum is deferred for v1).
      'FIGURE_MINIMUM',
      // the template's own group labels.
      'GROUP_LABELS',
      // comments that say nothing left out, where the administrator chooses it.
      'LEAVE_OUT_SAYING_NOTHING',
    ]);
    for (const option of RBL_AGREED_OPTIONS) {
      expect(RBL_OPTIONS).toContain(option);
    }
    expect(new Set(RBL_AGREED_OPTIONS).size).toBe(RBL_AGREED_OPTIONS.length);
  });

  it('leave out every option that was not adopted', () => {
    const notAgreed: readonly RblOption[] = [
      'GROUP_WEIGHTED',
      'OTHERS_GROUPS_CHOSEN',
      'QUESTION_WEIGHTS',
      'COMPETENCY_MEAN',
      'REVERSED_QUESTIONS',
      'NOT_APPLICABLE',
      'PERCENT_OF_RANGE',
      'GAP_SETTINGS',
      'COMMENT_MINIMUM',
    ];
    for (const option of notAgreed) {
      expect(RBL_AGREED_OPTIONS).not.toContain(option);
    }
    expect([...RBL_AGREED_OPTIONS, ...notAgreed].sort()).toEqual([...RBL_OPTIONS].sort());
  });

  it('holds every option a ruling gates, in UPPER_SNAKE, each once, with a guard', () => {
    for (const option of RBL_OPTIONS) {
      expect(option).toMatch(/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/);
      expect(isRblOption(option)).toBe(true);
    }
    expect(new Set(RBL_OPTIONS).size).toBe(RBL_OPTIONS.length);
    expect(isRblOption('pooled')).toBe(false);
    expect(RBL_OPTIONS).toEqual(
      expect.arrayContaining(['GROUP_EQUAL', 'GROUP_WEIGHTED', 'QUESTION_MEAN', 'BAND_SETS', 'MAPS']),
    );
  });

  it('gives no word "score", "grade" or "rank" to any option', () => {
    for (const option of RBL_OPTIONS) {
      expect(option).not.toMatch(/SCORE|GRADE|RANK/);
    }
  });
});

describe('the error codes of report templates', () => {
  it('each have the one status the plan gives', () => {
    expect(RBL_ERROR_STATUS).toEqual({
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
    });
  });

  it('are in the one closed set of the contract, with their statuses', () => {
    for (const code of RBL_ERROR_CODES) {
      expect(ERROR_CODES).toContain(code);
      expect(ERROR_STATUS[code]).toBe(RBL_ERROR_STATUS[code]);
      expect(isRblErrorCode(code)).toBe(true);
    }
    expect(isRblErrorCode('report_template_stale')).toBe(false);
  });
});

describe('the limits of the rule', () => {
  it('are the numbers the product fixes', () => {
    expect(RBL_LIMITS).toMatchObject({
      nameLength: 200,
      descriptionLength: 2000,
      blocks: 30,
      titleLength: 120,
      textLength: 4000,
      competencies: 40,
      weightMin: 1,
      weightMax: 10,
      bandsMin: 2,
      bandsMax: 5,
      bandSets: 8,
      bandSchemes: 3,
      maps: 10,
      parts: 12,
      minimumMin: 3,
      minimumMax: 20,
      copyrightLineLength: 200,
      definitionBytes: 256 * 1024,
    });
  });
});

// The definition holds every setting of the rule and nothing else: a field that
// could lower a minimum, pool groups or name a rater has no place.
export type DefinitionHoldsRule4 = MustBeTrue<
  Equal<
    keyof ReportTemplateDefinition,
    | 'schemaVersion'
    | 'blocks'
    | 'parts'
    | 'scoring'
    | 'display'
    | 'gap'
    | 'minimums'
    | 'bandSets'
    | 'bandSchemes'
    | 'maps'
    | 'labels'
    | 'shortLabels'
    // what is done with comments that say nothing; it can only remove text from released comments.
    | 'commentsSayingNothing'
    // the copyright line the reports carry; plain text, it lowers no protection.
    | 'copyrightLine'
  >
>;
export type DefinitionIsVersion1 = MustBeTrue<
  Equal<ReportTemplateDefinition['schemaVersion'], 1>
>;
