import { Injectable, inject } from '@angular/core';
import {
  ORGANISATION_ROUTES,
  ORG_STRUCTURE_ROUTES,
  type AddOrgUnitRequest,
  type ChangeOrgUnitRequest,
  type OrgLevelId,
  type OrgStructureDetail,
  type OrganisationList,
  type OrgUnit,
  type OrgUnitId,
  type SaveOrgLevelsRequest,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

/**
 * The organisation list and the structure it hangs on: one method a route,
 * typed by the contract. It holds no state and no rule.
 */
@Injectable({ providedIn: 'root' })
export class OrganisationApi {
  private readonly api = inject(ApiClientService);

  /** Every entry, active and retired, each followed by what is inside it. */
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

  /** The levels, each with how many entries and people it holds. */
  structure(): Observable<OrgStructureDetail> {
    return this.api.get(ORG_STRUCTURE_ROUTES.structure);
  }

  /** Saves the whole ordered list of levels. */
  saveLevels(request: SaveOrgLevelsRequest): Observable<OrgStructureDetail> {
    return this.api.put(ORG_STRUCTURE_ROUTES.structure, request);
  }

  /** Removes a level with every entry of it; its people move up. */
  removeLevel(
    id: OrgLevelId,
    editCounter: number,
  ): Observable<OrgStructureDetail> {
    return this.api.post(ORG_STRUCTURE_ROUTES.removeLevel(id), { editCounter });
  }
}
