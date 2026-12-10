import type { HttpParams } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { CycleId } from '@orbit360/contract';
import { type Observable, of } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';
import { AdminHomeApi } from './admin-home.api';

const CYCLE = '22222222-2222-4222-8222-222222222222' as CycleId;

function setUp() {
  const answer = { answered: true };
  const get = vi.fn<(path: string, params?: HttpParams) => Observable<unknown>>(
    () => of(answer),
  );
  TestBed.configureTestingModule({
    providers: [{ provide: ApiClientService, useValue: { get } }],
  });
  return { api: TestBed.inject(AdminHomeApi), get, answer };
}

describe('AdminHomeApi', () => {
  it('asks at GET /admin-home, naming no cycle, so that the server chooses by the rule', () => {
    const { api, get, answer } = setUp();
    let got: unknown;

    api.home().subscribe((home) => (got = home));

    const [path, params] = get.mock.calls[0];
    expect(path).toBe('/admin-home');
    expect(params?.toString() ?? '').toBe('');
    expect(got).toBe(answer);
  });

  it('names the cycle the address holds as cycleId', () => {
    const { api, get } = setUp();

    api.home(CYCLE).subscribe();

    const [path, params] = get.mock.calls[0];
    expect(path).toBe('/admin-home');
    expect(params?.toString()).toBe(`cycleId=${CYCLE}`);
  });
});
