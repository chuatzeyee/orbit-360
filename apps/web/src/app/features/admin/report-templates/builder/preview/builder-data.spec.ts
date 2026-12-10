import type { RateeReportDetail, ReportPreview } from '@orbit360/contract';
import { ApiFailure } from '../../../../../core/api/api-failure';
import { TEMPLATE_ID } from '../../testing/templates.testing';
import { BLANK, loadedBuilder } from '../testing/builder.testing';
import { probeOf, rememberedSource } from './builder-data';

describe('the results a design is drawn with', () => {
  it('asks with the design’s own data settings and for every comment, whatever the design shows', () => {
    const data = { ...BLANK.data, display: { ...BLANK.data.display, decimalPlaces: 2 as const } };
    const probe = probeOf({ ...BLANK, data, pages: [] });

    expect(probe.data).toBe(data);
    expect(probe.pages.at(-1)?.blocks).toEqual([
      expect.objectContaining({ kind: 'COMMENTS', questions: 'ALL', groups: null }),
    ]);
  });

  it('keeps the report it is given, and draws the design from it', () => {
    const { store, previews } = loadedBuilder();
    const report = { design: { pages: [] } } as unknown as RateeReportDetail;

    store.data.read(BLANK, { kind: 'EXAMPLE', example: 'CYCLE_A' }, TEMPLATE_ID);
    expect(store.data.state().kind).toBe('LOADING');
    expect(store.resolved()).toBeNull();

    previews[0].next({ report } as ReportPreview);
    expect(store.data.state()).toEqual({
      kind: 'READY',
      source: { kind: 'EXAMPLE', example: 'CYCLE_A' },
      report,
    });
  });

  it('says why results were refused, with the problems of a design that does not fit', () => {
    const { store, previews } = loadedBuilder();
    const problems = [{ path: 'pages.0', message: 'No such section.' }];

    store.data.read(BLANK, { kind: 'EXAMPLE', example: 'CYCLE_A' }, TEMPLATE_ID);
    previews[0].error(
      new ApiFailure(
        422,
        'REPORT_TEMPLATE_DOES_NOT_FIT',
        'Refused.',
        { problems },
        'req-1',
      ),
    );

    const state = store.data.state();
    expect(state.kind).toBe('REFUSED');
    expect(state.kind === 'REFUSED' && state.problems).toEqual(problems);
    expect(store.resolved()).toBeNull();
  });
});

describe('the results last chosen for a template', () => {
  afterEach(() => sessionStorage.clear());

  it('are none until some are read, and never anything but a source', () => {
    expect(rememberedSource('t-kept')).toBeNull();
    sessionStorage.setItem('orbit.builder.results.t-kept', '{"kind":"CYCLE"}');
    expect(rememberedSource('t-kept')).toBeNull();
    sessionStorage.setItem('orbit.builder.results.t-kept', 'not json');
    expect(rememberedSource('t-kept')).toBeNull();
    sessionStorage.setItem(
      'orbit.builder.results.t-kept',
      '{"kind":"CYCLE","cycleId":"c","rateeId":"r","more":1}',
    );
    expect(rememberedSource('t-kept')).toEqual({
      kind: 'CYCLE',
      cycleId: 'c',
      rateeId: 'r',
    });
  });
});
