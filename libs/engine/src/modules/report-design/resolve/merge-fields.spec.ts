import { BLANK_REPORT_DESIGN } from '../defaults/blank-design';
import { paragraphsOf } from '../defaults/make';
import { releasedOf } from '../calc/released';
import { reportWith } from '../testing/reports';
import { chaptersOf } from './chapters';
import {
  dateWords,
  fieldText,
  mergeTextOf,
  richTextOf,
  type FieldContext,
} from './merge-fields';

const contextOf = (
  hidden: 'NONE' | 'PEER',
  subject: FieldContext['subject'] = null,
): FieldContext => ({
  released: releasedOf(reportWith(hidden), BLANK_REPORT_DESIGN.data),
  subject,
  noSubjectOf: null,
});

describe('the fields of a design', () => {
  it('writes a date as a calendar date in product time', () => {
    const space = String.fromCharCode(0xa0);
    expect(dateWords('2026-06-26T08:00:00.000Z')).toBe(
      ['26', 'Jun', '2026'].join(space),
    );
    // Late evening in UTC is already the next day on the product's clock.
    expect(dateWords('2026-12-31T17:00:00.000Z')).toBe(
      ['1', 'Jan', '2027'].join(space),
    );
    expect(dateWords('not a date')).toBe('');
  });

  it('stand for the facts of the report', () => {
    const context = contextOf('NONE');
    expect(fieldText('RATEE_NAME', context)).toBe('Example reviewee');
    expect(fieldText('JOB_TITLE', context)).toBe('Example job title');
    expect(fieldText('RUN_NAME', context)).toBe('A cycle for designs');
    expect(fieldText('REPORT_LINE', context)).toBe(
      'Built with Standard report, version 1',
    );
  });

  it('stand for the subject of a repeat, and for nothing outside one', () => {
    expect(fieldText('SUBJECT', contextOf('NONE'))).toBe('');
    expect(
      fieldText(
        'SUBJECT',
        contextOf('NONE', { over: 'SECTION', key: 'Planning' }),
      ),
    ).toBe('Planning');
    expect(
      fieldText(
        'SUBJECT',
        contextOf('NONE', { over: 'RATER_GROUP', key: 'PEER' }),
      ),
    ).toBe('Peers');
    expect(
      fieldText('SUBJECT', {
        ...contextOf('NONE'),
        noSubjectOf: 'QUESTION_WITH_COMMENTS',
      }),
    ).toBe('Comments');
  });

  it('print the fixed words where a count is withheld, never a number', () => {
    const peers = { over: 'RATER_GROUP', key: 'PEER' } as const;
    expect(fieldText('GROUP_RESPONSES', contextOf('NONE', peers))).toBe('3');
    expect(fieldText('GROUP_RESPONSES', contextOf('PEER', peers))).toBe(
      'Not shown',
    );
    expect(fieldText('RESPONDENTS_SHOWN', contextOf('PEER'))).toBe('6');
  });

  it('are written into a line, an unknown name left as it is', () => {
    expect(
      mergeTextOf('{RATEE_NAME}, {JOB_TITLE} {NOT_A_FIELD}', contextOf('NONE')),
    ).toBe('Example reviewee, Example job title {NOT_A_FIELD}');
  });

  it.each([
    ['Mid-year $& review', 'Run: Mid-year $& review for Example reviewee'],
    ['Cost $$ centre', 'Run: Cost $$ centre for Example reviewee'],
    ["Q$'A", "Run: Q$'A for Example reviewee"],
    ['Tail $` end', 'Run: Tail $` end for Example reviewee'],
    ['The {RATEE_NAME} round', 'Run: The {RATEE_NAME} round for Example reviewee'],
  ])('are written as they are, whatever a name holds: %s', (runName, line) => {
    const context = contextOf('NONE');
    const named: FieldContext = {
      ...context,
      released: {
        ...context.released,
        facts: { ...context.released.facts, runName },
      },
    };
    expect(mergeTextOf('Run: {RUN_NAME} for {RATEE_NAME}', named)).toBe(line);
  });

  it('are written into formatted text as plain characters', () => {
    const doc = richTextOf(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'For ', marks: [{ type: 'bold' }] },
              { type: 'field', attrs: { name: 'RATEE_NAME' } },
            ],
          },
          ...paragraphsOf('A second line').content,
        ],
      },
      contextOf('NONE'),
    );
    expect(doc.content[0]).toEqual({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'For ', marks: [{ type: 'bold' }] },
        { type: 'text', text: 'Example reviewee' },
      ],
    });
    expect(JSON.stringify(doc)).not.toContain('"field"');
  });
});

describe('the chapters of a run of pages', () => {
  it('are the runs of neighbouring pages with the same name', () => {
    expect(chaptersOf(['Start', 'Start', 'Middle', '', '', 'Start'])).toEqual({
      chapters: [
        { name: 'Start', start: 0, end: 2 },
        { name: 'Middle', start: 2, end: 3 },
        { name: '', start: 3, end: 5 },
        { name: 'Start', start: 5, end: 6 },
      ],
      of: [0, 0, 1, 2, 2, 3],
    });
  });

  it('are none for no page', () => {
    expect(chaptersOf([])).toEqual({ chapters: [], of: [] });
  });
});
