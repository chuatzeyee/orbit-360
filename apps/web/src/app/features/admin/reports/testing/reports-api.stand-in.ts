// Test support only: a stand-in for the reporting area's data access, answered by the
// spec. Each call hands back a subject, so that a spec decides when and how it ends.
import type { Provider } from '@angular/core';
import { signal } from '@angular/core';
import type {
  CycleId,
  CycleListRequest,
  CycleResultsDetail,
  CycleSummary,
  IsoDateTime,
  Page,
  RateeReportDetail,
  RateeReportListRequest,
  RateeReportSummary,
  SignedInPerson,
  UserId,
  UserRole,
} from '@orbit360/contract';
import { ERROR_STATUS, type ErrorCode } from '@orbit360/contract';
import { NEVER, Subject } from 'rxjs';
import { ApiFailure, NoAnswer } from '../../../../core/api/api-failure';
import { SessionService } from '../../../../core/auth';
import { ReportsApi } from '../../../reports/data/reports.api';
import { CyclesApi } from '../../cycles/cycles.api';
import { ExportJobsService } from '../../exports/export-jobs.service';

export const CYCLE = 'c-1' as CycleId;
export const OTHER_CYCLE = 'c-2' as CycleId;
export const RATEE = 'u-aisha' as UserId;

interface Call<T> {
  readonly arguments: readonly unknown[];
  readonly answer: Subject<T>;
}

/** Every call made, by operation, each waiting for the spec to answer it. */
export class ReportsApiStandIn {
  readonly calls = {
    resultsState: [] as Call<CycleResultsDetail>[],
    computeAgain: [] as Call<CycleResultsDetail>[],
    ratees: [] as Call<Page<RateeReportSummary>>[],
    report: [] as Call<RateeReportDetail>[],
    cycles: [] as Call<Page<CycleSummary>>[],
  };

  private called<T>(list: Call<T>[], ...given: readonly unknown[]) {
    const answer = new Subject<T>();
    list.push({ arguments: given, answer });
    return answer.asObservable();
  }

  resultsState = (cycleId: CycleId) =>
    this.called(this.calls.resultsState, cycleId);
  computeAgain = (cycleId: CycleId) =>
    this.called(this.calls.computeAgain, cycleId);
  ratees = (cycleId: CycleId, request: RateeReportListRequest) =>
    this.called(this.calls.ratees, cycleId, request);
  report = (cycleId: CycleId, rateeId: UserId) =>
    this.called(this.calls.report, cycleId, rateeId);
  /** The route, as the `CyclesApi` gives it to the chooser. */
  list = (request: CycleListRequest) => this.called(this.calls.cycles, request);
}

/** Ends the latest call of an operation with its answer. */
export function answer<T>(calls: readonly Call<T>[], value: T): void {
  const call = calls.at(-1);
  if (!call) {
    throw new Error('no call to answer');
  }
  call.answer.next(value);
  call.answer.complete();
}

/** Ends the latest call of an operation as the access layer hands a refusal over. */
export function refuse<T>(
  calls: readonly Call<T>[],
  code: ErrorCode | null,
  details?: unknown,
): void {
  const call = calls.at(-1);
  if (!call) {
    throw new Error('no call to refuse');
  }
  call.answer.error(
    code === null
      ? new NoAnswer()
      : new ApiFailure(
          ERROR_STATUS[code],
          code,
          'A sentence from the server.',
          details,
          'req-7',
        ),
  );
}

/** The stand-in in place of the data access, and a signed-in person of the role given. */
export function standIns(
  api: ReportsApiStandIn,
  role: UserRole = 'HR_ADMIN',
): Provider[] {
  const person = {
    id: 'u-latha' as UserId,
    username: 'latha',
    displayName: 'Latha Menon',
    email: 'latha@orbit360.test',
    jobTitle: null,
    role,
    passwordIsTemporary: false,
  } satisfies SignedInPerson;
  return [
    { provide: ReportsApi, useValue: api },
    { provide: CyclesApi, useValue: api },
    {
      provide: SessionService,
      useValue: {
        person: signal(person),
        ended: signal(false),
        restored: NEVER,
      },
    },
    // The control is mounted on both pages; none of these specs starts an export.
    { provide: ExportJobsService, useValue: {} },
  ];
}

/** The state of cycle A's results: closed, computed on 26 Jun 2026 at 14:32, not released. */
export function results(
  extra: Partial<CycleResultsDetail> = {},
): CycleResultsDetail {
  return {
    cycleId: CYCLE,
    cycleName: 'Mid-year 360 review 2026',
    cycleStatus: 'CLOSED',
    closedAt: '2026-06-25T17:30:00.000Z' as IsoDateTime,
    rateeCount: 124,
    resultsStatus: 'COMPUTED',
    resultsComputedAt: '2026-06-26T06:32:00.000Z' as IsoDateTime,
    resultsFailureReason: null,
    excludedAnswerCount: 0,
    resultsReleased: false,
    canRecompute: true,
    ...extra,
  };
}
