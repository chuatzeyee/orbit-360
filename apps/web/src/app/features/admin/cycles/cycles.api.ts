import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  ActivateCycleRequest,
  AddAssignmentRequest,
  AddCycleRateesRequest,
  AddCycleRateesResult,
  AssignmentGenerationResult,
  AssignmentId,
  CreateCycleRequest,
  CycleAssignmentListRequest,
  CycleAssignmentSummary,
  CycleCompletionSummary,
  CycleDetail,
  CycleId,
  CycleListRequest,
  CycleRateeListRequest,
  CycleRateeSummary,
  CycleReadiness,
  CycleSummary,
  Page,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

// The addresses of the cycle area, built here and nowhere else.
const CYCLES = '/cycles';
const cycle = (cycleId: CycleId, rest = ''): string =>
  `${CYCLES}/${cycleId}${rest}`;

/** A request as query parameters. A parameter with no value is left out, never sent empty. */
export function queryOf(request: object): HttpParams {
  return Object.entries(request)
    .filter(([, value]) => value !== undefined && value !== '')
    .reduce(
      (params, [name, value]) => params.set(name, String(value)),
      new HttpParams(),
    );
}

/**
 * The cycle area of the API as the screens use it: the routes of the cycle area, one method each,
 * taking and returning the contract's types. It holds no state and no rule, and hands a
 * refusal on as the access layer gave it. A route that takes no request is sent none.
 */
@Injectable({ providedIn: 'root' })
export class CyclesApi {
  private readonly api = inject(ApiClientService);

  list(request: CycleListRequest): Observable<Page<CycleSummary>> {
    return this.api.get(CYCLES, queryOf(request));
  }

  /** The cycle is created as a draft. */
  create(request: CreateCycleRequest): Observable<CycleDetail> {
    return this.api.post(CYCLES, request);
  }

  read(cycleId: CycleId): Observable<CycleDetail> {
    return this.api.get(cycle(cycleId));
  }

  /** Everything activation would test. It changes nothing. */
  readiness(cycleId: CycleId): Observable<CycleReadiness> {
    return this.api.get(cycle(cycleId, '/readiness'));
  }

  activate(
    cycleId: CycleId,
    request: ActivateCycleRequest,
  ): Observable<CycleDetail> {
    return this.api.post(cycle(cycleId, '/activate'), request);
  }

  close(cycleId: CycleId): Observable<CycleDetail> {
    return this.api.post(cycle(cycleId, '/close'), null);
  }

  releaseResults(cycleId: CycleId): Observable<CycleDetail> {
    return this.api.post(cycle(cycleId, '/release-results'), null);
  }

  ratees(
    cycleId: CycleId,
    request: CycleRateeListRequest,
  ): Observable<Page<CycleRateeSummary>> {
    return this.api.get(cycle(cycleId, '/ratees'), queryOf(request));
  }

  /** All the people named are added, or none is. */
  addRatees(
    cycleId: CycleId,
    request: AddCycleRateesRequest,
  ): Observable<AddCycleRateesResult> {
    return this.api.post(cycle(cycleId, '/ratees'), request);
  }

  assignments(
    cycleId: CycleId,
    request: CycleAssignmentListRequest,
  ): Observable<Page<CycleAssignmentSummary>> {
    return this.api.get(cycle(cycleId, '/assignments'), queryOf(request));
  }

  addAssignment(
    cycleId: CycleId,
    request: AddAssignmentRequest,
  ): Observable<CycleAssignmentSummary> {
    return this.api.post(cycle(cycleId, '/assignments'), request);
  }

  removeAssignment(
    cycleId: CycleId,
    assignmentId: AssignmentId,
  ): Observable<void> {
    return this.api.delete(cycle(cycleId, `/assignments/${assignmentId}`));
  }

  /** From the list of reviewees and the reporting line as they stand. */
  generateAssignments(
    cycleId: CycleId,
  ): Observable<AssignmentGenerationResult> {
    return this.api.post(cycle(cycleId, '/assignments/generate'), null);
  }

  /** Counted when it is asked for. */
  completion(cycleId: CycleId): Observable<CycleCompletionSummary> {
    return this.api.get(cycle(cycleId, '/completion'));
  }
}
