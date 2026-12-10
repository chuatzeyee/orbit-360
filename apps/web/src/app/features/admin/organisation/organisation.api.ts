import { Injectable, inject } from '@angular/core';
import {
  ORGANISATION_ROUTES,
  type AddOrgUnitRequest,
  type ChangeOrgUnitRequest,
  type OrganisationList,
  type OrgUnit,
  type OrgUnitId,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

/**
 * The organisation list: its four routes, one method each, typed
 * by the contract. It holds no state and no rule. The person form reads the list from
 * here to offer its three choices.
 */
@Injectable({ providedIn: 'root' })
export class OrganisationApi {
  private readonly api = inject(ApiClientService);

  /** Every entry, active and retired, Divisions each followed by what is inside them. */
  list(): Observable<OrganisationList> {
    return this.api.get(ORGANISATION_ROUTES.list);
  }

  add(request: AddOrgUnitRequest): Observable<OrgUnit> {
    return this.api.post(ORGANISATION_ROUTES.list, request);
  }

  /** Rename, recode, retire or restore; every field is sent. */
  change(id: OrgUnitId, request: ChangeOrgUnitRequest): Observable<OrgUnit> {
    return this.api.patch(ORGANISATION_ROUTES.one(id), request);
  }

  /** Refused as `ORG_UNIT_IN_USE` while people or entries below use it. */
  remove(id: OrgUnitId): Observable<void> {
    return this.api.delete(ORGANISATION_ROUTES.one(id));
  }
}
