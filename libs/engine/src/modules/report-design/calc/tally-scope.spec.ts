import { BLANK_REPORT_DESIGN } from '../defaults/blank-design';
import { queryOf } from '../defaults/make';
import { reportWith, type HiddenGroup } from '../testing/reports';
import { releasedOf } from './released';
import { runQuery } from './run-query';

/**
 * The tally (each value of the scale) on a page about one section counts
 * that section's ratings, on the scale its questions are on. Worked by
 * hand on the cycle of run-query.spec: Planning is question 3, where the
 * others rated 4 (manager), 4, 3, 4 (peers) and 4, 3, 4, 3 (direct reports).
 */

const DATA = BLANK_REPORT_DESIGN.data;
const TALLY = queryOf({ source: 'SCALE_VALUES' }, 'RESPONSE_COUNT', {
  series: { kind: 'ALL_OTHERS' },
});

function tally(section: string | null, hidden: HiddenGroup = 'NONE') {
  const result = runQuery(
    TALLY,
    [],
    releasedOf(reportWith(hidden), DATA),
    section === null ? null : { over: 'SECTION', key: section },
  );
  return result.rows.map(
    ({ name, cells }) =>
      `${name}: ${cells.map((cell) => ('text' in cell ? cell.text : cell.outcome)).join(' ')}`,
  );
}

describe('the tally on a page about a section', () => {
  it('counts the ratings of that section only', () => {
    expect(tally('Planning')).toEqual(['1: 0', '2: 0', '3: 3', '4: 5', '5: 0']);
    expect(tally(null)).not.toEqual(tally('Planning'));
  });

  it('runs on the scale of the section where that is not the main one', () => {
    expect(tally('Overall')).toHaveLength(10);
  });

  it('counts only what is released: a group under its minimum adds nothing', () => {
    // Without the peers: manager 4, direct reports 4, 3, 4, 3.
    expect(tally('Planning', 'PEER')).toEqual([
      '1: 0',
      '2: 0',
      '3: 2',
      '4: 3',
      '5: 0',
    ]);
  });

  it('has a marker for a group under its minimum at every value', () => {
    const spread = releasedOf(reportWith('PEER'), DATA).sectionSpreads.get(
      'Planning',
    );
    expect(spread).toHaveLength(5);
    for (const { members } of spread ?? []) {
      expect(
        members.find(({ raterGroupType }) => raterGroupType === 'PEER')?.count,
      ).toMatchObject({ outcome: 'WITHHELD' });
    }
  });
});
