import type { HttpParams } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type {
  CreatePersonRequest,
  OrgUnitId,
  UpdatePersonRequest,
  UserId,
} from '@orbit360/contract';
import { type Observable, of } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';
import { PeopleApi } from './people.api';

const AISHA = '11111111-1111-4111-8111-111111111111' as UserId;
const DELIVERY = '22222222-2222-4222-8222-222222222222' as OrgUnitId;

function setUp() {
  const answer = { answered: true };
  const read = (): Observable<unknown> => of(answer);
  const client = {
    get: vi.fn<(path: string, params?: HttpParams) => Observable<unknown>>(
      read,
    ),
    post: vi.fn<(path: string, body: unknown) => Observable<unknown>>(read),
    put: vi.fn<(path: string, body: unknown) => Observable<unknown>>(read),
    patch: vi.fn<(path: string, body: unknown) => Observable<unknown>>(read),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: ApiClientService, useValue: client }],
  });
  return { api: TestBed.inject(PeopleApi), client, answer };
}

/** What a read was asked with: its address and its query, as the address bar would show it. */
function asked(client: ReturnType<typeof setUp>['client']): [string, string] {
  const [path, params] = client.get.mock.calls[0];
  return [path, params?.toString() ?? ''];
}

describe('PeopleApi', () => {
  it('asks for the list at GET /users with the query of the contract', () => {
    const { api, client } = setUp();

    api
      .list({
        search: 'tan',
        role: 'MANAGER',
        status: 'ALL',
        divisionId: DELIVERY,
        managerId: AISHA,
        sort: 'division',
        direction: 'desc',
        page: 2,
        pageSize: 10,
      })
      .subscribe();

    expect(asked(client)).toEqual([
      '/users',
      `search=tan&role=MANAGER&status=ALL&divisionId=${DELIVERY}&managerId=${AISHA}&sort=division&direction=desc&page=2&pageSize=10`,
    ]);
  });

  it('leaves out a parameter with no value, and never sends one empty', () => {
    const { api, client } = setUp();

    api
      .list({ search: '', role: undefined, divisionId: undefined, page: 1 })
      .subscribe();

    expect(asked(client)).toEqual(['/users', 'page=1']);
  });

  it('sends the yes-or-no of a reporting line that needs attention as a word', () => {
    const { api, client } = setUp();

    api.list({ reportingLineNeedsAttention: false }).subscribe();

    expect(asked(client)).toEqual([
      '/users',
      'reportingLineNeedsAttention=false',
    ]);
  });

  it('asks for the overview at GET /users/overview', () => {
    const { api, client } = setUp();

    api.overview().subscribe();

    expect(asked(client)).toEqual(['/users/overview', '']);
  });

  it('asks for one person at GET /users/:userId and hands on the answer', () => {
    const { api, client, answer } = setUp();
    let got: unknown;

    api.read(AISHA).subscribe((person) => (got = person));

    expect(asked(client)).toEqual([`/users/${AISHA}`, '']);
    expect(got).toBe(answer);
  });

  it('creates a person with POST /users and the request as its body', () => {
    const { api, client } = setUp();
    const request: CreatePersonRequest = {
      username: 'ben.thorne',
      displayName: 'Ben Thorne',
      email: 'ben.thorne@example.org',
      role: 'STAFF',
      managerId: AISHA,
    };

    api.create(request).subscribe();

    expect(client.post).toHaveBeenCalledExactlyOnceWith('/users', request);
  });

  it('changes details with PATCH /users/:userId and the request as its body', () => {
    const { api, client } = setUp();
    const request = {
      expectedUpdatedAt: '2026-11-26T01:00:00.000Z',
      jobTitle: null,
    } as UpdatePersonRequest;

    api.update(AISHA, request).subscribe();

    expect(client.patch).toHaveBeenCalledExactlyOnceWith(
      `/users/${AISHA}`,
      request,
    );
  });

  it('changes a role with PUT /users/:userId/role', () => {
    const { api, client } = setUp();

    api.changeRole(AISHA, { role: 'MANAGER' }).subscribe();

    expect(client.put).toHaveBeenCalledExactlyOnceWith(`/users/${AISHA}/role`, {
      role: 'MANAGER',
    });
  });

  it.each([
    [
      '12',
      'deactivate',
      (api: PeopleApi): Observable<unknown> => api.deactivate(AISHA),
    ],
    [
      '13',
      'reactivate',
      (api: PeopleApi): Observable<unknown> => api.reactivate(AISHA),
    ],
    [
      '14',
      'reset-password',
      (api: PeopleApi): Observable<unknown> => api.resetPassword(AISHA),
    ],
    [
      '15',
      'unlock',
      (api: PeopleApi): Observable<unknown> => api.unlock(AISHA),
    ],
  ] as const)(
    'route %s: POST /users/:userId/%s, with no body',
    (_route, segment, call) => {
      const { api, client } = setUp();

      call(api).subscribe();

      expect(client.post).toHaveBeenCalledExactlyOnceWith(
        `/users/${AISHA}/${segment}`,
        null,
      );
    },
  );
});
