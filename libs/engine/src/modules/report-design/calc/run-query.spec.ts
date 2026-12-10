import type { Calculation, DesignQuery } from '@orbit360/contract';
import { BLANK_REPORT_DESIGN } from '../defaults/blank-design';
import { queryOf } from '../defaults/make';
import {
  reportOfSelfOnly,
  reportWith,
  type HiddenGroup,
} from '../testing/reports';
import { releasedOf } from './released';
import type { Subject } from './rows';
import { runQuery } from './run-query';

/**
 * The calculations on a cycle worked by hand. Others of the main scale:
 * the manager rated 3, 4, 4; three peers 2, 3, 4 then 3, 4, 3 then 4, 3, 4;
 * four direct reports 2, 3, 4 then 3, 4, 3 then 4, 3, 4 then 2, 4, 3. Self
 * rated 4, 5, 2. Questions 1 and 2 are Communication, 3 is Planning.
 */

const DATA = BLANK_REPORT_DESIGN.data;

/** A query run on the report with the group named not shown: each row as its name and its cells in short. */
function run(
  query: DesignQuery,
  hidden: HiddenGroup = 'NONE',
  extra: readonly Calculation[] = [],
  subject: Subject | null = null,
) {
  const result = runQuery(
    query,
    extra,
    releasedOf(reportWith(hidden), DATA),
    subject,
  );
  return {
    ...result,
    columns: result.columns.map(({ label }) => label),
    table: result.rows.map(
      ({ name, cells }) =>
        `${name}: ${cells
          .map((cell) =>
            cell.outcome === 'RELEASED'
              ? `${cell.text}${cell.label === null ? '' : ` (${cell.label})`}`
              : cell.outcome === 'WITHHELD'
                ? `withheld ${cell.minimum}`
                : 'none',
          )
          .join(' | ')}`,
    ),
  };
}

const SECTIONS = {
  source: 'SECTIONS',
  keys: ['Communication', 'Planning'],
} as const;
const GROUPS = { kind: 'RATER_GROUPS', groups: null } as const;

describe('a query worked out on a report', () => {
  it('gives the mean of others, pooled as the report combines them and rounded once', () => {
    // Communication: 51 over 16 ratings is 3.1875; Planning: 29 over 8 is 3.625.
    expect(run(queryOf(SECTIONS, 'MEAN_OF_OTHERS')).table).toEqual([
      'Communication: 3.2',
      'Planning: 3.6',
    ]);
    expect(run(queryOf({ source: 'OVERALL' }, 'MEAN_OF_OTHERS')).table).toEqual(
      ['Overall: 3.3'],
    );
  });

  it('gives a column a rater group, in the fixed order, under the report’s names', () => {
    const result = run(queryOf(SECTIONS, 'MEAN', { series: GROUPS }));
    expect(result.columns).toEqual([
      'Self',
      'Manager',
      'Peers',
      'Direct reports',
    ]);
    expect(result.table).toEqual([
      'Communication: 4.5 | 3.5 | 3.2 | 3.1',
      'Planning: 2.0 | 4.0 | 3.7 | 3.5',
    ]);
  });

  it('puts a marker with the minimum where a group is not shown, and leaves it out of others', () => {
    const result = run(queryOf(SECTIONS, 'MEAN', { series: GROUPS }), 'PEER');
    expect(result.table).toEqual([
      'Communication: 4.5 | 3.5 | withheld 3 | 3.1',
      'Planning: 2.0 | 4.0 | withheld 3 | 3.5',
    ]);
    // Without the peers: 32 over 10 and 18 over 5.
    expect(run(queryOf(SECTIONS, 'MEAN_OF_OTHERS'), 'PEER').table).toEqual([
      'Communication: 3.2',
      'Planning: 3.6',
    ]);
  });

  it('keeps the chosen groups only, and says nothing of the rest', () => {
    const result = run(
      queryOf(SECTIONS, 'MEAN', {
        series: { kind: 'RATER_GROUPS', groups: ['MANAGER', 'SELF'] },
      }),
    );
    expect(result.columns).toEqual(['Self', 'Manager']);
  });

  it('gives self beside others', () => {
    const result = run(
      queryOf({ source: 'OVERALL' }, 'MEAN', {
        series: { kind: 'SELF_AND_OTHERS' },
      }),
    );
    expect(result.columns).toEqual(['Others', 'Self']);
    expect(result.table).toEqual(['Overall: 3.3 | 3.7']);
  });

  it('gives the gap on the figures as shown, with its direction in words', () => {
    expect(run(queryOf(SECTIONS, 'GAP')).table).toEqual([
      'Communication: 1.3 (others lower)',
      'Planning: 1.6 (others higher)',
    ]);
  });

  it('names the lowest and the highest group as groups, and the spread between them', () => {
    expect(run(queryOf(SECTIONS, 'LOWEST_GROUP')).table).toEqual([
      'Communication: 3.1 (Direct reports)',
      'Planning: 3.5 (Direct reports)',
    ]);
    expect(run(queryOf(SECTIONS, 'HIGHEST_GROUP')).table).toEqual([
      'Communication: 3.5 (Manager)',
      'Planning: 4.0 (Manager)',
    ]);
    expect(run(queryOf(SECTIONS, 'GROUP_SPREAD')).table).toEqual([
      'Communication: 0.4',
      'Planning: 0.5',
    ]);
  });

  it('ranks only the groups that are shown, so a hidden group is never the lowest', () => {
    const hidden = run(
      queryOf(
        { source: 'QUESTIONS', of: { section: 'Communication' } },
        'LOWEST_GROUP',
      ),
      'PEER',
    );
    expect(hidden.table.join(' ')).not.toMatch(/Peers/);
  });

  it('needs two shown groups to compare, and says not shown where one is hidden', () => {
    // Only the manager is left among others once both anonymous groups are out of reach.
    const released = releasedOf(reportOfSelfOnly(), DATA);
    const result = runQuery(
      queryOf(SECTIONS, 'GROUP_SPREAD'),
      [],
      released,
      null,
    );
    result.rows.forEach(({ cells }) =>
      expect(cells[0].outcome).not.toBe('RELEASED'),
    );
  });

  it('counts the responses of the groups shown, and of each group', () => {
    expect(run(queryOf({ source: 'OVERALL' }, 'RESPONSE_COUNT')).table).toEqual(
      ['Overall: 9'],
    );
    expect(
      run(queryOf({ source: 'OVERALL' }, 'RESPONSE_COUNT'), 'PEER').table,
    ).toEqual(['Overall: 6']);
    expect(
      run(
        queryOf({ source: 'RATER_GROUPS', groups: null }, 'RESPONSE_COUNT'),
        'PEER',
      ).table,
    ).toEqual([
      'Self: 1',
      'Manager: 1',
      'Peers: withheld 3',
      'Direct reports: 4',
    ]);
  });

  it('gives a figure as a share of its scale, as a percentage', () => {
    // 3.1875 on a scale of 1 to 5 is 2.1875 of 4.
    expect(
      run(
        queryOf(SECTIONS, 'SHARE_OF_SCALE', {
          series: { kind: 'ALL_OTHERS' },
          format: { decimals: null, as: 'PERCENT' },
        }),
      ).table,
    ).toEqual(['Communication: 55%', 'Planning: 65%']);
  });

  it('gives the spread of ratings over the values of the scale', () => {
    const spread = queryOf({ source: 'SCALE_VALUES' }, 'SHARE_OF_RATINGS', {
      series: { kind: 'ALL_OTHERS' },
      format: { decimals: null, as: 'PERCENT' },
    });
    expect(run(spread).table).toEqual([
      '1: 0%',
      '2: 13%',
      '3: 42%',
      '4: 46%',
      '5: 0%',
    ]);
    expect(
      run(
        {
          ...spread,
          calculation: 'RESPONSE_COUNT',
          series: GROUPS,
          format: { decimals: null, as: 'NUMBER' },
        },
        'PEER',
      ).table[1],
    ).toBe('2: 1 | 0 | withheld 3 | 2');
  });

  it('writes a figure at the places the query asks for, else the design’s', () => {
    expect(
      run(
        queryOf(SECTIONS, 'MEAN_OF_OTHERS', {
          format: { decimals: 2, as: 'NUMBER' },
        }),
      ).table,
    ).toEqual(['Communication: 3.19', 'Planning: 3.63']);
    expect(
      run(
        queryOf(SECTIONS, 'MEAN_OF_OTHERS', {
          format: { decimals: 0, as: 'NUMBER' },
        }),
      ).table,
    ).toEqual(['Communication: 3', 'Planning: 4']);
  });

  it('adds columns that take no series beside the series', () => {
    const result = run(queryOf(SECTIONS, 'MEAN', { series: GROUPS }), 'NONE', [
      'MEAN_OF_OTHERS',
      'GAP',
    ]);
    expect(result.columns).toEqual([
      'Self',
      'Manager',
      'Peers',
      'Direct reports',
      'Others',
      'Gap',
    ]);
    expect(result.table[0]).toBe(
      'Communication: 4.5 | 3.5 | 3.2 | 3.1 | 3.2 | 1.3 (others lower)',
    );
  });

  it('gives the questions of a section, a choice question without a figure', () => {
    expect(
      run(queryOf({ source: 'QUESTIONS', of: { section: 'Planning' } }, 'SELF'))
        .table,
    ).toEqual(['Plans ahead: 2.0', 'Works best: none']);
  });

  it('gives the one row of a repeat’s subject', () => {
    expect(
      run(
        queryOf({ source: 'SUBJECT' }, 'MEAN', {
          series: { kind: 'ALL_OTHERS' },
        }),
        'NONE',
        [],
        { over: 'SECTION', key: 'Planning' },
      ).table,
    ).toEqual(['Planning: 3.6']);
    expect(
      run(queryOf({ source: 'SUBJECT' }, 'RESPONSE_COUNT'), 'PEER', [], {
        over: 'RATER_GROUP',
        key: 'PEER',
      }).table,
    ).toEqual(['Peers: withheld 3']);
  });

  it('leaves out a section or an item the report has not, without failing', () => {
    expect(
      run(queryOf({ source: 'SECTIONS', keys: ['Gone', 'Planning'] }, 'SELF'))
        .table,
    ).toEqual(['Planning: 2.0']);
  });

  it('picks the highest and the lowest by a value, and sorts and limits', () => {
    const questions = { source: 'QUESTIONS', of: 'ALL' } as const;
    expect(
      run(
        queryOf(questions, 'MEAN_OF_OTHERS', {
          pick: { kind: 'TOP', n: 2, by: 'MEAN_OF_OTHERS' },
          sort: { by: 'VALUE', direction: 'DESC' },
        }),
      ).table,
    ).toEqual(['Overall effectiveness: 7.3', 'Plans ahead: 3.6']);
    expect(
      run(
        queryOf(questions, 'MEAN_OF_OTHERS', {
          pick: { kind: 'BOTTOM', n: 1, by: 'MEAN_OF_OTHERS' },
        }),
      ).table,
    ).toEqual(['Communicates clearly: 2.9']);
    expect(
      run(
        queryOf(questions, 'SELF', {
          sort: { by: 'NAME', direction: 'ASC' },
          limit: 2,
        }),
      ).table,
    ).toEqual(['Communicates clearly: 4.0', 'Listens well: 5.0']);
  });

  it('keeps to the rows with a gap at the threshold, with the report’s sentence for each', () => {
    const result = run(queryOf(SECTIONS, 'GAP', { only: 'GAPS_AT_THRESHOLD' }));
    expect(result.rows.map(({ sentence }) => sentence)).toEqual([
      'Self 4.5, others 3.2. Others rate it lower.',
      'Others 3.6, self 2.0. Others rate it higher.',
    ]);
    expect(result.caption).toBe(
      'Categories where self and others differ by 1.0 or more.',
    );
  });

  it('says so in one sentence where there is no row', () => {
    const none = run(
      queryOf({ source: 'SECTIONS', keys: ['Gone'] }, 'GAP', {
        only: 'GAPS_AT_THRESHOLD',
      }),
    );
    expect(none.table).toEqual([]);
    expect(none.note).toBe('No gap of 1.0 or more between self and others.');
  });
});
