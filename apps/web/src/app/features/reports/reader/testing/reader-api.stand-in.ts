// Test support only: the readers' calls, each answered by the spec when it chooses.
import { type Provider, signal } from '@angular/core';
import { NO_NOTICE } from '../../../data-protection/testing/no-notice';
import type {
  CycleId,
  IsoDateTime,
  MyReportSummary,
  PersonRef,
  RateeReportDetail,
  TeamCycleReportsSummary,
  UnpagedList,
  UserId,
} from '@orbit360/contract';
import { ERROR_STATUS, type ErrorCode } from '@orbit360/contract';
import { NEVER, Subject } from 'rxjs';
import { ApiFailure, NoAnswer } from '../../../../core/api/api-failure';
import { SessionService } from '../../../../core/auth';
import { aPerson } from '../../../../core/auth/session.testing';
import { CoachApi } from '../../coach/coach.api';
import { ReportsApi } from '../../data/reports.api';

export const CYCLE = 'c-1' as CycleId;
export const ME = 'u-1' as UserId;

type Pending<T> = Subject<T>[];

/** Every call made, by operation, each waiting for the spec to answer it. */
export class ReaderApiStandIn {
  readonly calls = {
    mine: [] as Pending<UnpagedList<MyReportSummary>>,
    team: [] as Pending<UnpagedList<TeamCycleReportsSummary>>,
    report: [] as Pending<RateeReportDetail>,
  };
  readonly asked: unknown[][] = [];
  /** Each time the coach's status was asked for, and for which cycle. Unanswered unless the spec answers. */
  readonly coach: { cycleId: string; answer: Subject<unknown> }[] = [];

  private called<T>(list: Pending<T>, ...given: unknown[]) {
    const answer = new Subject<T>();
    list.push(answer);
    this.asked.push(given);
    return answer.asObservable();
  }

  mine = () => this.called(this.calls.mine);
  team = () => this.called(this.calls.team);
  report = (cycleId: CycleId, rateeId: UserId) =>
    this.called(this.calls.report, cycleId, rateeId);
}

export function answer<T>(calls: Pending<T>, value: T): void {
  const call = calls.at(-1);
  if (!call) throw new Error('no call to answer');
  call.next(value);
  call.complete();
}

export function refuse<T>(calls: Pending<T>, code: ErrorCode | null): void {
  const call = calls.at(-1);
  if (!call) throw new Error('no call to refuse');
  call.error(
    code === null
      ? new NoAnswer()
      : new ApiFailure(ERROR_STATUS[code], code, 'From the server.', undefined, 'req-9'),
  );
}

export function standIns(api: ReaderApiStandIn): Provider[] {
  return [
    NO_NOTICE,
    { provide: ReportsApi, useValue: api },
    {
      provide: CoachApi,
      useValue: {
        status: (cycleId: string) => {
          const answer = new Subject<unknown>();
          api.coach.push({ cycleId, answer });
          return answer;
        },
      },
    },
    {
      provide: SessionService,
      useValue: {
        person: signal(aPerson()),
        ended: signal(false),
        restored: NEVER,
      },
    },
  ];
}

export const cycleA = {
  id: CYCLE,
  name: 'Mid-year 360 review 2026',
  closedAt: '2026-06-25T17:30:00.000Z' as IsoDateTime,
};

export const person = (id: string, displayName: string): PersonRef =>
  ({ id: id as UserId, displayName }) as PersonRef;

export const mineOf = (...items: MyReportSummary[]) => ({ items });
export const teamOf = (...items: TeamCycleReportsSummary[]) => ({ items });
