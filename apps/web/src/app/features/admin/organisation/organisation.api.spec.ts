import { TestBed } from '@angular/core/testing';
import type { OrgUnitId } from '@orbit360/contract';
import { type Observable, of } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';
import { OrganisationApi } from './organisation.api';

const DELIVERY = '22222222-2222-4222-8222-222222222222' as OrgUnitId;

function setUp() {
  const read = (): Observable<unknown> => of({ answered: true });
  const client = {
    get: vi.fn<(path: string) => Observable<unknown>>(read),
    post: vi.fn<(path: string, body: unknown) => Observable<unknown>>(read),
    patch: vi.fn<(path: string, body: unknown) => Observable<unknown>>(read),
    delete: vi.fn<(path: string) => Observable<unknown>>(read),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: ApiClientService, useValue: client }],
  });
  return { api: TestBed.inject(OrganisationApi), client };
}

describe('OrganisationApi', () => {
  it('reads the whole list at GET /organisation/units', () => {
    const { api, client } = setUp();

    api.list().subscribe();

    expect(client.get).toHaveBeenCalledWith('/organisation/units');
  });

  it('adds an entry with POST', () => {
    const { api, client } = setUp();
    const request = {
      level: 'DIVISION' as const,
      parentId: null,
      name: 'DELIVERY',
      code: 'DELIVERY',
    };

    api.add(request).subscribe();

    expect(client.post).toHaveBeenCalledWith('/organisation/units', request);
  });

  it('changes an entry with PATCH, every field sent', () => {
    const { api, client } = setUp();
    const request = { name: 'Delivery', code: 'DEL', isActive: false };

    api.change(DELIVERY, request).subscribe();

    expect(client.patch).toHaveBeenCalledWith(
      `/organisation/units/${DELIVERY}`,
      request,
    );
  });

  it('removes an entry with DELETE', () => {
    const { api, client } = setUp();

    api.remove(DELIVERY).subscribe();

    expect(client.delete).toHaveBeenCalledWith(
      `/organisation/units/${DELIVERY}`,
    );
  });
});
