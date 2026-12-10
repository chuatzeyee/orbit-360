import type { HttpParams } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type {
  AssignmentId,
  CreateCycleRequest,
  DateOnly,
} from '@orbit360/contract';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';
import { AISHA, CYCLE, IMRAN, VERSION, aRefusal } from './cycle.testing';
import { CyclesApi } from './cycles.api';

const ASSIGNMENT = '40000000-0000-4000-8000-999999999999' as AssignmentId;

function setUp() {
  const answer = { answered: true };
  const client = {
    get: vi.fn((_path: string, _params?: HttpParams) => of(answer)),
    post: vi.fn((_path: string, _body: unknown) => of(answer)),
    delete: vi.fn((_path: string) => of(undefined)),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: ApiClientService, useValue: client }],
  });
  return { api: TestBed.inject(CyclesApi), client, answer };
}

/** What the last read was asked with: its address and its query, as the address bar would show it. */
function asked(client: ReturnType<typeof setUp>['client']): [string, string] {
  const [path, params] = client.get.mock.calls[0];
  return [path, params?.toString() ?? ''];
}

describe('CyclesApi', () => {
  it('asks for the list at GET /cycles, leaving out every parameter that has no value', () => {
    const { api, client } = setUp();

    api.list({ page: 2, search: '', status: undefined }).subscribe();

    expect(asked(client)).toEqual(['/cycles', 'page=2']);
  });

  it('creates at POST /cycles with the request as it was built', async () => {
    const { api, client, answer } = setUp();
    const request: CreateCycleRequest = {
      name: '2026 year-end review',
      surveyVersionId: VERSION,
      startDate: '2026-12-01' as DateOnly,
      endDate: '2026-12-18' as DateOnly,
      raterGroups: ['SELF', 'PEER'],
      minimum: 3,
    };

    await expect(firstValueFrom(api.create(request))).resolves.toBe(answer);

    expect(client.post).toHaveBeenCalledWith('/cycles', request);
  });

  it('reads a cycle, its readiness and its completion at their own addresses', () => {
    const { api, client } = setUp();

    api.read(CYCLE).subscribe();
    api.readiness(CYCLE).subscribe();
    api.completion(CYCLE).subscribe();

    expect(client.get.mock.calls.map(([path]) => path)).toEqual([
      `/cycles/${CYCLE}`,
      `/cycles/${CYCLE}/readiness`,
      `/cycles/${CYCLE}/completion`,
    ]);
  });

  it('activates with exactly the groups confirmed', () => {
    const { api, client } = setUp();
    const request = {
      confirmedSmallGroups: [
        { rateeId: AISHA.id, raterGroupType: 'DIRECT_REPORT' as const },
      ],
    };

    api.activate(CYCLE, request).subscribe();

    expect(client.post).toHaveBeenCalledWith(
      `/cycles/${CYCLE}/activate`,
      request,
    );
  });

  it('closes, releases and generates with no body', () => {
    const { api, client } = setUp();

    api.close(CYCLE).subscribe();
    api.releaseResults(CYCLE).subscribe();
    api.generateAssignments(CYCLE).subscribe();

    expect(client.post.mock.calls).toEqual([
      [`/cycles/${CYCLE}/close`, null],
      [`/cycles/${CYCLE}/release-results`, null],
      [`/cycles/${CYCLE}/assignments/generate`, null],
    ]);
  });

  it('lists the reviewees a page at a time and adds the people named', () => {
    const { api, client } = setUp();

    api.ratees(CYCLE, { page: 3 }).subscribe();
    api.addRatees(CYCLE, { userIds: [AISHA.id] }).subscribe();

    expect(asked(client)).toEqual([`/cycles/${CYCLE}/ratees`, 'page=3']);
    expect(client.post).toHaveBeenCalledWith(`/cycles/${CYCLE}/ratees`, {
      userIds: [AISHA.id],
    });
  });

  it('lists, adds and removes an assignment under the cycle', () => {
    const { api, client } = setUp();
    const request = {
      raterId: IMRAN.id,
      rateeId: AISHA.id,
      raterGroupType: 'PEER' as const,
    };

    api.assignments(CYCLE, { page: 1 }).subscribe();
    api.addAssignment(CYCLE, request).subscribe();
    api.removeAssignment(CYCLE, ASSIGNMENT).subscribe();

    expect(asked(client)).toEqual([`/cycles/${CYCLE}/assignments`, 'page=1']);
    expect(client.post).toHaveBeenCalledWith(
      `/cycles/${CYCLE}/assignments`,
      request,
    );
    expect(client.delete).toHaveBeenCalledWith(
      `/cycles/${CYCLE}/assignments/${ASSIGNMENT}`,
    );
  });

  it('hands a refusal on as it came', async () => {
    const { api, client } = setUp();
    const refusal = aRefusal('CYCLE_NOT_DRAFT', { status: 'ACTIVE' });
    client.post.mockReturnValueOnce(throwError(() => refusal));

    await expect(firstValueFrom(api.generateAssignments(CYCLE))).rejects.toBe(
      refusal,
    );
  });
});
