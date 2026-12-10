import {
  FIGURE_TYPES,
  REPEAT_OVERS,
  type DesignQuery,
  type RepeatOver,
} from '@orbit360/contract';
import { reportDesignDefaultsMake as make } from '@orbit360/engine';
import {
  type QueryPlace,
  calculationsOffered,
  extrasOffered,
  problemsOf,
  rowsFor,
  seriesOffered,
  settled,
  sourcesOffered,
} from './query-choices';

const REPEATS: readonly (RepeatOver | null)[] = [null, ...REPEAT_OVERS];
const SECTIONS = ['Communication', 'Delivery'];

const PLACES: readonly QueryPlace[] = REPEATS.flatMap((repeat) =>
  [SECTIONS, []].flatMap((sections): QueryPlace[] => [
    { kind: 'TABLE', repeat, sections },
    { kind: 'BIG_NUMBER', repeat, sections },
    ...FIGURE_TYPES.map(
      (figureType): QueryPlace => ({
        kind: 'FIGURE',
        figureType,
        repeat,
        sections,
      }),
    ),
  ]),
);

const START: DesignQuery = make.queryOf({ source: 'OVERALL' }, 'MEAN', {
  series: { kind: 'RATER_GROUPS', groups: null },
  pick: { kind: 'TOP', n: 3, by: 'GAP' },
  only: 'GAPS_AT_THRESHOLD',
});

describe('query choices', () => {
  it('offers at least one source of rows wherever a query stands', () => {
    for (const place of PLACES) {
      expect(sourcesOffered(place).length).toBeGreaterThan(0);
    }
  });

  it('offers only choices the rules of the engine accept, in every place', () => {
    let made = 0;
    for (const place of PLACES) {
      for (const source of sourcesOffered(place)) {
        for (const calculation of calculationsOffered(source, place)) {
          for (const kind of seriesOffered(source, calculation, place)) {
            const query = settled(
              {
                ...START,
                rows: rowsFor(source, place),
                calculation,
                series:
                  kind === 'RATER_GROUPS' ? { kind, groups: null } : { kind },
              },
              place,
            );
            expect(query.calculation).toBe(calculation);
            expect(query.series.kind).toBe(kind);
            expect(problemsOf(query, place)).toEqual([]);
            made += 1;
          }
        }
      }
    }
    expect(made).toBeGreaterThan(200);
  });

  it('settles a query that no longer goes with its place', () => {
    const tally: QueryPlace = {
      kind: 'FIGURE',
      figureType: 'TALLY',
      repeat: null,
      sections: [],
    };
    const query = settled(
      make.queryOf({ source: 'SECTIONS', keys: null }, 'MEAN', {
        series: { kind: 'SELF_AND_OTHERS' },
      }),
      tally,
    );
    expect(query.calculation).toBe('RESPONSE_COUNT');
    expect(problemsOf(query, tally)).toEqual([]);
  });

  it('gives the same query back where nothing had to give', () => {
    const table: QueryPlace = { kind: 'TABLE', repeat: null, sections: [] };
    const query = make.queryOf({ source: 'SECTIONS', keys: null }, 'MEAN', {
      series: { kind: 'RATER_GROUPS', groups: null },
    });
    expect(settled(query, table)).toBe(query);
  });

  it('offers the subject only under a repeat that has one', () => {
    const under = (repeat: RepeatOver | null) =>
      sourcesOffered({ kind: 'TABLE', repeat, sections: [] });
    expect(under(null)).not.toContain('SUBJECT');
    expect(under('QUESTION_WITH_COMMENTS')).not.toContain('SUBJECT');
    expect(under('SECTION')).toContain('SUBJECT');
    expect(under('RATER_GROUP')).toContain('SUBJECT');
  });

  it('takes the questions of the subject off a page that no longer repeats', () => {
    const query = make.queryOf({ source: 'QUESTIONS', of: 'SUBJECT' }, 'MEAN', {
      series: { kind: 'RATER_GROUPS', groups: null },
    });
    const next = settled(query, { kind: 'TABLE', repeat: null, sections: [] });
    expect(next.rows).toEqual({ source: 'QUESTIONS', of: 'ALL' });
  });

  it('keeps a big number to one figure', () => {
    const place: QueryPlace = {
      kind: 'BIG_NUMBER',
      repeat: null,
      sections: SECTIONS,
    };
    const query = settled(
      make.queryOf({ source: 'SECTIONS', keys: null }, 'MEAN', {
        series: { kind: 'RATER_GROUPS', groups: null },
        pick: { kind: 'TOP', n: 2, by: 'GAP' },
      }),
      place,
    );
    expect(query.rows).toEqual({ source: 'SECTIONS', keys: ['Communication'] });
    expect(query.series.kind).toBe('ALL_OTHERS');
    expect(query.pick).toEqual({ kind: 'ALL' });
    expect(problemsOf(query, place)).toEqual([]);
    expect(
      sourcesOffered({ kind: 'BIG_NUMBER', repeat: null, sections: [] }),
    ).not.toContain('SECTIONS');
  });

  it('offers extra columns only for rows that have a self and an others figure', () => {
    expect(extrasOffered('SECTIONS')).toContain('GAP');
    expect(extrasOffered('RATER_GROUPS')).toEqual([]);
    expect(extrasOffered('SCALE_VALUES')).toEqual([]);
  });
});
