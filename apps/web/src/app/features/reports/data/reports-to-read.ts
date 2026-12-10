import {
  type EnvironmentProviders,
  Injectable,
  computed,
  effect,
  inject,
  provideEnvironmentInitializer,
  untracked,
} from '@angular/core';
import type {
  MyReportSummary,
  TeamCycleReportsSummary,
} from '@orbit360/contract';
import { type Observable, forkJoin, map, tap } from 'rxjs';
import { SessionService } from '../../../core/auth';
import {
  NOTHING_TO_READ,
  REPORTS_TO_READ,
} from '../../../core/layout/report-availability';
import { ReportsApi } from './reports.api';

/** The two lists of a reader: the released reports about them, and those of their team. */
export interface ReaderLists {
  readonly mine: readonly MyReportSummary[];
  readonly team: readonly TeamCycleReportsSummary[];
}

/**
 * Reads what the signed-in person has to read and tells the navigation. The route is not built, so the two answers are taken from the routes,
 * which hold exactly the reports the route would give the caller: an item is offered
 * only when its list has a row. An answer that could not be had offers nothing.
 */
@Injectable({ providedIn: 'root' })
export class ReportsToRead {
  private readonly api = inject(ReportsApi);
  private readonly toRead = inject(REPORTS_TO_READ);

  /** Both lists, telling the navigation what they hold on the way. */
  read(): Observable<ReaderLists> {
    return forkJoin({ mine: this.api.mine(), team: this.api.team() }).pipe(
      map(({ mine, team }) => ({ mine: mine.items, team: team.items })),
      tap((lists) => this.toRead.set(availability(lists))),
    );
  }

  /** Reads again, for the navigation only. */
  refresh(): void {
    this.read().subscribe({ error: () => this.forget() });
  }

  /** Offers no report item: nobody is signed in, or the answer could not be had. */
  forget(): void {
    this.toRead.set(NOTHING_TO_READ);
  }
}

/** What the two lists say to the navigation. */
export function availability({ mine, team }: ReaderLists) {
  return {
    own: mine.length > 0,
    team: team.some((cycle) => cycle.ratees.length > 0),
  };
}

/**
 * Reads the two answers whenever a person becomes signed in (and has replaced a
 * temporary password), and forgets them when nobody is.
 */
export function provideReportsToRead(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => {
    const reader = inject(ReportsToRead);
    const session = inject(SessionService);
    const who = computed(() => {
      const person = session.person();
      return person && !person.passwordIsTemporary ? person.id : null;
    });
    effect(() => {
      const id = who();
      untracked(() => (id ? reader.refresh() : reader.forget()));
    });
  });
}
