import type { HttpParams } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type {
  CycleId,
  CycleResultsDetail,
  Page,
  RateeReportDetail,
  RateeReportSummary,
  UserId,
} from '@orbit360/contract';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';
import { ApiFailure } from '../../../core/api/api-failure';
import { ReportsApi } from './reports.api';

const CYCLE = 'c-1' as CycleId;
const RATEE = 'u-aisha' as UserId;

function setUp(answer: unknown = {}) {
  const client = {
    get: vi.fn((path: string, params?: HttpParams) => {
      void [path, params];
      return of(answer);
    }),
    post: vi.fn((path: string, body: unknown) => {
      void [path, body];
      return of(answer);
    }),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: ApiClientService, useValue: client }],
  });
  return { api: TestBed.inject(ReportsApi), client };
}

/** The query of the last read, as the address would carry it. */
const queryOf = (client: ReturnType<typeof setUp>['client']) =>
  client.get.mock.calls.at(-1)?.[1]?.toString();

describe('ReportsApi', () => {
  it('reads the state of a cycle’s results at the contract’s address', async () => {
    const state = { cycleId: CYCLE } as CycleResultsDetail;
    const { api, client } = setUp(state);

    const answer: CycleResultsDetail = await firstValueFrom(
      api.resultsState(CYCLE),
    );

    expect(answer).toBe(state);
    expect(client.get).toHaveBeenCalledWith('/reports/cycles/c-1');
  });

  it('asks for the results to be computed again, with no body', async () => {
    const state = { cycleId: CYCLE } as CycleResultsDetail;
    const { api, client } = setUp(state);

    const answer: CycleResultsDetail = await firstValueFrom(
      api.computeAgain(CYCLE),
    );

    expect(answer).toBe(state);
    expect(client.post).toHaveBeenCalledWith(
      '/reports/cycles/c-1/recompute',
      undefined,
    );
  });

  it('reads one page of a cycle’s reports', async () => {
    const page = { items: [], total: 0, page: 2, pageSize: 50 };
    const { api, client } = setUp(page);

    const answer: Page<RateeReportSummary> = await firstValueFrom(
      api.ratees(CYCLE, {
        page: 2,
        search: 'tan',
        sort: 'completion',
        direction: 'desc',
      }),
    );

    expect(answer).toBe(page);
    expect(client.get.mock.calls[0][0]).toBe('/reports/cycles/c-1/ratees');
    expect(queryOf(client)).toBe(
      'page=2&sort=completion&direction=desc&search=tan',
    );
  });

  it('leaves out every parameter that has no value, and never sends an empty search', async () => {
    const { api, client } = setUp();

    await firstValueFrom(api.ratees(CYCLE, {}));
    expect(queryOf(client)).toBe('');

    await firstValueFrom(
      api.ratees(CYCLE, { page: 1, search: '   ', sort: undefined }),
    );
    expect(queryOf(client)).toBe('page=1');
  });

  it('reads one person’s report', async () => {
    const report = { resultsReleased: true } as RateeReportDetail;
    const { api, client } = setUp(report);

    const answer: RateeReportDetail = await firstValueFrom(
      api.report(CYCLE, RATEE),
    );

    expect(answer).toBe(report);
    expect(client.get).toHaveBeenCalledWith(
      '/reports/cycles/c-1/ratees/u-aisha',
    );
  });

  it('hands a refusal on exactly as the access layer gave it', async () => {
    const refusal = new ApiFailure(
      409,
      'REPORT_RESULTS_NOT_READY',
      'A sentence from the server.',
      { resultsStatus: 'FAILED' },
      'req-1',
    );
    const { api, client } = setUp();
    client.get.mockReturnValue(throwError(() => refusal));

    await expect(firstValueFrom(api.report(CYCLE, RATEE))).rejects.toBe(
      refusal,
    );
  });

  it('reads the released reports about the caller, with no identifier sent', async () => {
    const list = { items: [] };
    const { api, client } = setUp(list);

    expect(await firstValueFrom(api.mine())).toBe(list);
    expect(client.get).toHaveBeenCalledWith('/reports/mine');
  });

  it('reads the released reports of the caller’s direct reports, with no identifier sent', async () => {
    const list = { items: [] };
    const { api, client } = setUp(list);

    expect(await firstValueFrom(api.team())).toBe(list);
    expect(client.get).toHaveBeenCalledWith('/reports/team');
  });
});
