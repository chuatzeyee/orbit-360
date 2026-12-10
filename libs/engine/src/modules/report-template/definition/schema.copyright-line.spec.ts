import { type ReportTemplateDefinition } from '@orbit360/contract';
import { checksumOf } from './canonical';
import { checkDefinition, optionsUsedBy } from './schema';
import {
  STANDARD_REPORT_TEMPLATE_CHECKSUM,
  STANDARD_REPORT_TEMPLATE_DEFINITION,
} from '../standard-template';

/**
 * The copyright line of a template: absent,
 * `null`, or one line of 1 to 200 characters with no white space at either
 * end; anything else refused at its path. A definition written before an earlier decision
 * has no such field and still passes, with its checksum unchanged. No
 * option gates it.
 */

const withLine = (value: unknown): unknown => ({
  ...STANDARD_REPORT_TEMPLATE_DEFINITION,
  copyrightLine: value,
});

const definitionOf = (checked: unknown): ReportTemplateDefinition =>
  (checked as { definition: ReportTemplateDefinition }).definition;

describe('the copyright line of a template', () => {
  it('passes a definition without it, as every one written before an earlier decision, the standard’s checksum unchanged', () => {
    const checked = checkDefinition(
      JSON.parse(JSON.stringify(STANDARD_REPORT_TEMPLATE_DEFINITION)),
    );

    expect(checked.ok).toBe(true);
    expect('copyrightLine' in definitionOf(checked)).toBe(false);
    expect(checksumOf(definitionOf(checked))).toBe(
      STANDARD_REPORT_TEMPLATE_CHECKSUM,
    );
    expect('copyrightLine' in STANDARD_REPORT_TEMPLATE_DEFINITION).toBe(false);
  });

  it.each([
    ['none', null],
    ['one character', '©'],
    ['200 characters', 'a'.repeat(200)],
    ['a line of words', '© 2025 Example. Not for reproduction.'],
  ])('passes %s', (_, value) => {
    const checked = checkDefinition(withLine(value));

    expect(checked.ok).toBe(true);
    expect(definitionOf(checked).copyrightLine).toBe(value);
  });

  it.each([
    ['an empty line', ''],
    ['201 characters', 'a'.repeat(201)],
    ['a line feed', 'one\ntwo'],
    ['a carriage return', 'one\rtwo'],
    ['a tab', 'one\ttwo'],
    ['a line separator', 'one two'],
    ['a paragraph separator', 'one two'],
    ['a leading space', ' line'],
    ['a trailing space', 'line '],
    ['a number', 2025],
    ['an array', ['line']],
  ])('refuses %s at its path', (_, value) => {
    const checked = checkDefinition(withLine(value));

    expect(checked.ok).toBe(false);
    expect(
      (checked as { problems: readonly { path: string }[] }).problems.map(
        ({ path }) => path,
      ),
    ).toEqual(['copyrightLine']);
  });

  it('is gated by no option', () => {
    expect(
      optionsUsedBy(definitionOf(checkDefinition(withLine('A line')))),
    ).toEqual(optionsUsedBy(STANDARD_REPORT_TEMPLATE_DEFINITION));
  });
});
