import {
  DESIGN_BLOCK_KINDS,
  DESIGN_MERGE_FIELDS,
  STARTING_DESIGNS,
} from './enums';
import { DESIGN_DATA_FIELDS, DESIGN_LIMITS } from './report-design';
import { fieldsWrittenIn } from './report-design-text';
import {
  DESIGN_CONTRAST,
  DESIGN_MOTION_LIMITS,
  DESIGN_THEME_VALUES,
  PALETTE_ROLES,
} from './report-design-theme';
import {
  REEL_REPORT_TEMPLATE_ID,
  REEL_REPORT_TEMPLATE_VERSION_ID,
  REPORT_TEMPLATE_SCHEMA_VERSIONS,
  RBL_LIMITS,
  STANDARD_REPORT_TEMPLATE_ID,
  STANDARD_REPORT_TEMPLATE_VERSION_ID,
} from './report-template';

describe('the contract of a report design', () => {
  it('is schema version 2, beside version 1 which stays readable', () => {
    expect(REPORT_TEMPLATE_SCHEMA_VERSIONS).toEqual([1, 2]);
  });

  it('gives the reel fixed identifiers of its own, in the standard’s form', () => {
    const ids = [
      STANDARD_REPORT_TEMPLATE_ID,
      STANDARD_REPORT_TEMPLATE_VERSION_ID,
      REEL_REPORT_TEMPLATE_ID,
      REEL_REPORT_TEMPLATE_VERSION_ID,
    ];
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) {
      expect(id).toMatch(/^01400000-0000-4000-8000-00000000000[1-4]$/);
    }
  });

  it('has sixteen kinds of block, one of which only a resolved design holds', () => {
    expect(DESIGN_BLOCK_KINDS).toHaveLength(16);
    expect(DESIGN_BLOCK_KINDS).toContain('STATEMENT');
  });

  it('carries version 1’s data settings by name, and none that could lower a minimum', () => {
    expect(DESIGN_DATA_FIELDS).toEqual([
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
    ]);
    expect(DESIGN_DATA_FIELDS).not.toContain('blocks');
    expect(DESIGN_DATA_FIELDS).not.toContain('parts');
    // A template's minimum can only be 3 or more: it raises, never lowers.
    expect(RBL_LIMITS.minimumMin).toBeGreaterThanOrEqual(3);
  });

  it('is smaller than the limit of version 1, and the database’s bound', () => {
    expect(DESIGN_LIMITS.designBytes).toBe(204_800);
    expect(DESIGN_LIMITS.designBytes).toBeLessThan(RBL_LIMITS.definitionBytes);
    expect(DESIGN_LIMITS.blocksPerPage * DESIGN_LIMITS.pages).toBeGreaterThan(
      DESIGN_LIMITS.blocks,
    );
  });

  it('offers three designs to start from', () => {
    expect(STARTING_DESIGNS).toEqual(['REEL', 'STANDARD', 'BLANK']);
  });

  it('asks for readable contrast: text, marks and a page’s own pair', () => {
    expect(DESIGN_CONTRAST).toEqual({ text: 4.5, mark: 3, customPair: 7 });
    expect(PALETTE_ROLES).toHaveLength(10);
  });

  it('keeps motion within what Play can finish before it turns the page', () => {
    const { dwellMin, durationMax, delayMax, restBeforeDwellEnds } =
      DESIGN_MOTION_LIMITS;
    expect(dwellMin).toBeGreaterThanOrEqual(restBeforeDwellEnds + 1000);
    expect(durationMax + delayMax).toBeLessThan(DESIGN_MOTION_LIMITS.dwellMax);
    expect(DESIGN_THEME_VALUES.pace.REGULAR).toBe(1);
  });
});

describe('the fields written in a line', () => {
  it('are the names in braces, in order, each as often as it is written', () => {
    expect(
      fieldsWrittenIn('{RATEE_NAME}, {JOB_TITLE} and {RATEE_NAME}'),
    ).toEqual(['RATEE_NAME', 'JOB_TITLE', 'RATEE_NAME']);
  });

  it('are none in plain text, and a name that is not a field is still given', () => {
    expect(fieldsWrittenIn('No field here')).toEqual([]);
    expect(fieldsWrittenIn('{NOT_A_FIELD}')).toEqual(['NOT_A_FIELD']);
    expect(DESIGN_MERGE_FIELDS).not.toContain('NOT_A_FIELD');
  });

  it('gives whatever stands in braces, so that a schema can refuse what is not a field', () => {
    expect(fieldsWrittenIn('{name} {} { RATEE_NAME }')).toEqual([
      'name',
      '',
      ' RATEE_NAME ',
    ]);
  });
});
