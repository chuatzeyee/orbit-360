import {
  CALCULATIONS,
  QUERY_ROW_SOURCES,
  QUERY_SERIES_KINDS,
  type DesignQuery,
} from '@orbit360/contract';
import { queryOf } from '../defaults/make';
import {
  FIGURE_CALCULATIONS,
  QUERY_RULES,
  calculationsFor,
  formatFor,
  gapFilterAllowed,
  pickCalculationsFor,
  queryProblems,
  seriesAllowed,
  standaloneFor,
} from './query-rules';

const TABLE = { kind: 'TABLE', repeat: null } as const;
const paths = (
  query: DesignQuery,
  place = TABLE as Parameters<typeof queryProblems>[1],
) =>
  queryProblems(query, place, 'pages.0.blocks.0.query').map(({ path }) => path);

describe('the rule table of a query', () => {
  it('has a row for every source and offers only known calculations and series', () => {
    expect(Object.keys(QUERY_RULES).sort()).toEqual(
      [...QUERY_ROW_SOURCES].sort(),
    );
    for (const source of QUERY_ROW_SOURCES) {
      for (const [calculation, series] of Object.entries(QUERY_RULES[source])) {
        expect(CALCULATIONS).toContain(calculation);
        expect(series.length).toBeGreaterThan(0);
        series.forEach((kind) => expect(QUERY_SERIES_KINDS).toContain(kind));
      }
    }
  });

  it('gives a mean a member to be the mean of, and the combined figures none', () => {
    expect(seriesAllowed('SECTIONS', 'MEAN')).toEqual([
      'ALL_OTHERS',
      'SELF_AND_OTHERS',
      'RATER_GROUPS',
    ]);
    expect(seriesAllowed('SECTIONS', 'MEAN_OF_OTHERS')).toEqual(['NONE']);
    expect(seriesAllowed('OVERALL', 'GAP')).toEqual(['NONE']);
  });

  it('takes no series where the row is the rater group', () => {
    expect(seriesAllowed('RATER_GROUPS', 'MEAN')).toEqual(['NONE']);
    expect(seriesAllowed('RATER_GROUPS', 'GAP')).toEqual([]);
    expect(calculationsFor('RATER_GROUPS')).toEqual([
      'MEAN',
      'RESPONSE_COUNT',
      'SHARE_OF_SCALE',
    ]);
  });

  it('offers the share of ratings for the values of the scale only', () => {
    const offering = QUERY_ROW_SOURCES.filter(
      (source) => seriesAllowed(source, 'SHARE_OF_RATINGS').length > 0,
    );
    expect(offering).toEqual(['SCALE_VALUES']);
    expect(calculationsFor('SCALE_VALUES')).toEqual([
      'RESPONSE_COUNT',
      'SHARE_OF_RATINGS',
    ]);
  });

  it('offers no calculation finer than a question and a rater group', () => {
    // Nothing in the catalogue is of one rater, one answer or one comment.
    expect(CALCULATIONS.join(' ')).not.toMatch(/RATER\b|ANSWER|RESPONDENT/);
  });

  it('ranks rows by a calculation that gives a number without a series', () => {
    expect(standaloneFor('SECTIONS')).toContain('LOWEST_GROUP');
    expect(pickCalculationsFor('SECTIONS')).toEqual([
      'MEAN_OF_OTHERS',
      'SELF',
      'GAP',
      'GROUP_SPREAD',
      'RESPONSE_COUNT',
    ]);
    expect(pickCalculationsFor('SCALE_VALUES')).toEqual([]);
  });

  it('writes the two shares as a percentage and every other as a number', () => {
    expect(
      CALCULATIONS.filter((each) => formatFor(each) === 'PERCENT'),
    ).toEqual(['SHARE_OF_SCALE', 'SHARE_OF_RATINGS']);
  });

  it('keeps to gaps only rows that have a self and an others’ figure', () => {
    expect(QUERY_ROW_SOURCES.filter(gapFilterAllowed)).toEqual([
      'OVERALL',
      'SECTIONS',
      'QUESTIONS',
      'ITEMS',
    ]);
  });
});

describe('the problems of a query where it stands', () => {
  const sections = { source: 'SECTIONS', keys: null } as const;

  it('finds none in a query from the table', () => {
    expect(
      paths(queryOf(sections, 'MEAN', { series: { kind: 'ALL_OTHERS' } })),
    ).toEqual([]);
  });

  it('refuses a calculation the rows do not have', () => {
    expect(
      paths(queryOf({ source: 'RATER_GROUPS', groups: null }, 'GAP')),
    ).toEqual(['pages.0.blocks.0.query.calculation']);
  });

  it('refuses a series the calculation cannot take', () => {
    expect(paths(queryOf(sections, 'MEAN'))).toEqual([
      'pages.0.blocks.0.query.series.kind',
    ]);
    expect(
      paths(
        queryOf(sections, 'GAP', {
          series: { kind: 'RATER_GROUPS', groups: null },
        }),
      ),
    ).toEqual(['pages.0.blocks.0.query.series.kind']);
  });

  it('refuses a format that is not the calculation’s', () => {
    expect(
      paths(
        queryOf(sections, 'MEAN_OF_OTHERS', {
          format: { decimals: null, as: 'PERCENT' },
        }),
      ),
    ).toEqual(['pages.0.blocks.0.query.format.as']);
  });

  it('refuses rows of the subject outside a repeat that has one', () => {
    const subject = queryOf({ source: 'SUBJECT' }, 'MEAN', {
      series: { kind: 'ALL_OTHERS' },
    });
    expect(paths(subject)).toEqual(['pages.0.blocks.0.query.rows.source']);
    expect(paths(subject, { kind: 'TABLE', repeat: 'SECTION' })).toEqual([]);
    expect(
      paths(subject, { kind: 'TABLE', repeat: 'QUESTION_WITH_COMMENTS' }),
    ).toEqual(['pages.0.blocks.0.query.rows.source']);
    const questions = queryOf({ source: 'QUESTIONS', of: 'SUBJECT' }, 'SELF');
    expect(paths(questions, { kind: 'TABLE', repeat: 'RATER_GROUP' })).toEqual([
      'pages.0.blocks.0.query.rows.of',
    ]);
  });

  it('refuses a pick by what the rows cannot be ranked by', () => {
    expect(
      paths(
        queryOf(sections, 'MEAN_OF_OTHERS', {
          pick: { kind: 'TOP', n: 3, by: 'LOWEST_GROUP' },
        }),
      ),
    ).toEqual(['pages.0.blocks.0.query.pick.by']);
  });

  it('asks a big number for a query that gives one figure', () => {
    const big = { kind: 'BIG_NUMBER', repeat: null } as const;
    expect(
      paths(queryOf({ source: 'OVERALL' }, 'MEAN_OF_OTHERS'), big),
    ).toEqual([]);
    expect(paths(queryOf(sections, 'MEAN_OF_OTHERS'), big)).toEqual([
      'pages.0.blocks.0.query',
    ]);
    expect(
      paths(
        queryOf({ source: 'OVERALL' }, 'MEAN', {
          series: { kind: 'SELF_AND_OTHERS' },
        }),
        big,
      ),
    ).toEqual(['pages.0.blocks.0.query']);
  });

  it('asks a figure for a calculation its type can draw', () => {
    expect(FIGURE_CALCULATIONS.DOT_PLOT).toEqual(['MEAN']);
    expect(
      paths(queryOf(sections, 'GAP'), {
        kind: 'FIGURE',
        figureType: 'TALLY',
        repeat: null,
      }),
    ).toEqual(['pages.0.blocks.0.query.calculation']);
  });

  it('refuses an extra column the rows do not have, at the column', () => {
    expect(
      paths(queryOf(sections, 'MEAN', { series: { kind: 'ALL_OTHERS' } }), {
        kind: 'TABLE',
        extraColumns: ['GAP', 'SHARE_OF_RATINGS'],
        repeat: null,
      }),
    ).toEqual(['pages.0.blocks.0.extraColumns.1']);
  });

  it('refuses the gap filter on rows with no gap', () => {
    expect(
      paths(
        queryOf({ source: 'SCALE_VALUES' }, 'SHARE_OF_RATINGS', {
          series: { kind: 'ALL_OTHERS' },
          only: 'GAPS_AT_THRESHOLD',
        }),
      ),
    ).toEqual(['pages.0.blocks.0.query.only']);
  });
});
