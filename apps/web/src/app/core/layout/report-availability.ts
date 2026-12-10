import { InjectionToken, WritableSignal, signal } from '@angular/core';

/**
 * Whether the signed-in person has a released report to read: one about themselves,
 * and one of a person whose recorded manager they are. The
 * navigation offers "My reports" and "Team reports" by these two answers and by nothing
 * else: the second follows the reporting line, not a role.
 *
 * Both are false by default and whenever the answer could not be had, so an item is
 * never offered on a guess. The reader sets them when the session becomes known,
 * whenever a page under the reports is opened and when a report is refused as not
 * released, so an item goes at the next page once a release is withdrawn.
 */
export interface ReportsToRead {
  readonly own: boolean;
  readonly team: boolean;
}

export const NOTHING_TO_READ: ReportsToRead = { own: false, team: false };

export const REPORTS_TO_READ = new InjectionToken<
  WritableSignal<ReportsToRead>
>('reports to read', {
  providedIn: 'root',
  factory: () => signal<ReportsToRead>(NOTHING_TO_READ),
});
