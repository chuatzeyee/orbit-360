import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  type AddPeopleRequest,
  type AddPeopleResult,
} from '@orbit360/contract';
import type {
  ChangeRoleRequest,
  CreatePersonRequest,
  Page,
  PeopleDirectoryOverview,
  PersonDetail,
  PersonListRequest,
  PersonSummary,
  ReactivatePersonResult,
  TemporaryPasswordResult,
  UpdatePersonRequest,
  UserId,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

// The addresses of the people directory, built here and nowhere else.
const PEOPLE = '/users';
const person = (userId: UserId, action = ''): string =>
  `${PEOPLE}/${userId}${action}`;

/** A request as query parameters. A parameter with no value is left out, never sent empty. */
function queryOf(request: object): HttpParams {
  return Object.entries(request)
    .filter(([, value]) => value !== undefined && value !== '')
    .reduce(
      (params, [name, value]) => params.set(name, String(value)),
      new HttpParams(),
    );
}

/**
 * The people directory and its account actions: the routes of the identity area, one method each, typed by the contract. It holds no
 * state and no rule. The search of the route is also how the screens look for a
 * person.
 */
@Injectable({ providedIn: 'root' })
export class PeopleApi {
  private readonly api = inject(ApiClientService);

  /** A page of the directory under the search, the filters and the order given. */
  list(request: PersonListRequest): Observable<Page<PersonSummary>> {
    return this.api.get(PEOPLE, queryOf(request));
  }

  /** The two counts, the departments in use and the roles the reader may give. */
  overview(): Observable<PeopleDirectoryOverview> {
    return this.api.get(`${PEOPLE}/overview`);
  }

  read(userId: UserId): Observable<PersonDetail> {
    return this.api.get(person(userId));
  }

  /** The one answer that holds the new person's temporary password. */
  create(request: CreatePersonRequest): Observable<TemporaryPasswordResult> {
    return this.api.post(PEOPLE, request);
  }

  /** Several people in one call: everyone is added, or nobody is. */
  addSeveral(request: AddPeopleRequest): Observable<AddPeopleResult> {
    return this.api.post('/users/bulk', request);
  }

  /** The details and the manager; only the fields sent are changed. */
  update(
    userId: UserId,
    request: UpdatePersonRequest,
  ): Observable<PersonDetail> {
    return this.api.patch(person(userId), request);
  }

  changeRole(
    userId: UserId,
    request: ChangeRoleRequest,
  ): Observable<PersonDetail> {
    return this.api.put(person(userId, '/role'), request);
  }

  deactivate(userId: UserId): Observable<PersonDetail> {
    return this.api.post(person(userId, '/deactivate'), null);
  }

  /** The temporary password is absent where the account was already active. */
  reactivate(userId: UserId): Observable<ReactivatePersonResult> {
    return this.api.post(person(userId, '/reactivate'), null);
  }

  /** Each call issues a new temporary password and signs the person out everywhere. */
  resetPassword(userId: UserId): Observable<TemporaryPasswordResult> {
    return this.api.post(person(userId, '/reset-password'), null);
  }

  unlock(userId: UserId): Observable<PersonDetail> {
    return this.api.post(person(userId, '/unlock'), null);
  }
}
