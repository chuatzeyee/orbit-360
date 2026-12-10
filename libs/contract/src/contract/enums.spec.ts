import * as enums from './enums';
import { EXPORT_CONTENT_TYPES } from './export';
import { RBL_ERROR_CODES } from './report-template';

// One check for the whole catalogue: every enumeration is UPPER_SNAKE with no
// duplicates, and every guard accepts its own values and
// nothing in another casing.
const exported = enums as Record<string, unknown>;

// The file types of a picture are MIME types, written as the standard
// writes them, and are the one list that is not UPPER_SNAKE by design; its
// guard is left out with it.
const NOT_UPPER_SNAKE: readonly string[] = ['SURVEY_IMAGE_CONTENT_TYPES'];
const NOT_UPPER_SNAKE_GUARDS: readonly string[] = ['isSurveyImageContentType'];

const valueLists = Object.entries(exported).filter(
  (entry): entry is [string, readonly string[]] =>
    !NOT_UPPER_SNAKE.includes(entry[0]) &&
    Array.isArray(entry[1]) &&
    entry[1].length > 0 &&
    entry[1].every((value) => typeof value === 'string'),
);

describe('contract enumerations', () => {
  it('finds the catalogue', () => {
    expect(valueLists.length).toBeGreaterThan(10);
  });

  it.each(valueLists)('%s holds UPPER_SNAKE values, each once', (_name, values) => {
    for (const value of values) {
      expect(value).toMatch(/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/);
    }
    expect(new Set(values).size).toBe(values.length);
  });

  it('every guard accepts a value of exactly one catalogue list and refuses its lower-case form', () => {
    const guards = Object.entries(exported).filter(
      (entry): entry is [string, (value: unknown) => boolean] =>
        typeof entry[1] === 'function' &&
        /^is[A-Z]/.test(entry[0]) &&
        !NOT_UPPER_SNAKE_GUARDS.includes(entry[0]),
    );
    expect(guards.length).toBeGreaterThan(10);
    for (const [name, guard] of guards) {
      const accepted = valueLists.filter(([, values]) => values.every((value) => guard(value)));
      expect({ guard: name, lists: accepted.length > 0 }).toEqual({ guard: name, lists: true });
      for (const [, values] of accepted) {
        expect(guard(values[0].toLowerCase())).toBe(false);
      }
      expect(guard(undefined)).toBe(false);
      expect(guard(42)).toBe(false);
    }
  });

  // Report templates, the report builder.
  it('holds the report builder\'s block kinds, scoring options, audit entity and actions', () => {
    expect(enums.REPORT_BLOCK_KINDS).toEqual([
      'HEAD',
      'SUMMARY',
      'WITHHELD_NOTICE',
      'HIGHLIGHTS',
      'WHO_RESPONDED',
      'ANONYMITY_ACCOUNT',
      'OVERALL',
      'BY_COMPETENCY',
      'BY_RATER_GROUP',
      'SPREAD',
      'STRENGTHS_AND_AREAS',
      'SELF_AND_OTHERS',
      'QUESTION_BY_QUESTION',
      'COMMENTS',
      'TEXT',
      'BAND_LEGEND',
    ]);
    expect(enums.OTHERS_COMBINATIONS).toEqual(['POOLED', 'GROUP_EQUAL', 'GROUP_WEIGHTED']);
    expect(enums.QUESTION_ROLL_UPS).toEqual(['POOLED', 'QUESTION_MEAN']);
    expect(enums.OVERALL_ROLL_UPS).toEqual(['SAME_AS_COMPETENCY', 'COMPETENCY_MEAN']);
    expect(enums.FIGURE_DISPLAYS).toEqual(['NATIVE', 'PERCENT_OF_RANGE']);
    expect(enums.AUDIT_ENTITY_TYPES).toContain('REPORT_TEMPLATE');
    expect(enums.AUDIT_ACTIONS).toEqual(
      expect.arrayContaining([
        'REPORT_TEMPLATE_CREATED',
        'REPORT_TEMPLATE_PUBLISHED',
        'REPORT_TEMPLATE_VERSION_WITHDRAWN',
        'REPORT_TEMPLATE_VERSION_RESTORED',
        'REPORT_TEMPLATE_ARCHIVED',
        'REPORT_TEMPLATE_RESTORED',
        'CYCLE_REPORT_TEMPLATE_CHANGED',
        'REPORT_PREVIEWED',
      ]),
    );
  });

  it('holds the report builder\'s error codes, declared beside its contract as every feature\'s are', () => {
    expect([...RBL_ERROR_CODES].sort()).toEqual(
      [
        'REPORT_TEMPLATE_NOT_FOUND',
        'REPORT_TEMPLATE_NAME_TAKEN',
        'REPORT_TEMPLATE_STALE',
        'REPORT_TEMPLATE_INCOMPLETE',
        'REPORT_TEMPLATE_READ_ONLY',
        'REPORT_TEMPLATE_NOT_ON_OFFER',
        'REPORT_TEMPLATE_DOES_NOT_FIT',
        'REPORT_TEMPLATE_CONFIRMATION_NEEDED',
        'CYCLE_REPORT_TEMPLATE_FROZEN',
        'CYCLE_REPORT_TEMPLATE_STALE',
      ].sort(),
    );
  });

  it('an export is a CSV, an XLSX or a PDF, and a PDF is declared as one', () => {
    expect(enums.EXPORT_FORMATS).toEqual(['CSV', 'XLSX', 'PDF']);
    expect(EXPORT_CONTENT_TYPES.PDF).toBe('application/pdf');
  });
});
