import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { SessionService } from '../../../core/auth';
import type { ReaderView } from './reader.words';

/**
 * Keeps a report under the list it belongs to: the reader's own report under My reports
 * (`/reports/:cycleId/:rateeId`) and anybody else's under Team reports
 * (`/reports/team/:cycleId/:rateeId`). An address under the wrong list is taken to the
 * right one, so someone else's report is never titled "My reports" and the reader's
 * own is never shown as a member of their team. Who may read it is still the server's
 * answer.
 */
export const inTheRightList: CanActivateFn = async (route) => {
  const router = inject(Router);
  const person = await inject(SessionService).whenKnown();
  const view = route.data['view'] as ReaderView;
  const cycleId = route.paramMap.get('cycleId') ?? '';
  const rateeId = route.paramMap.get('rateeId') ?? '';
  if (!person) {
    return true;
  }
  const own = rateeId === person.id;
  if (view === 'mine' && !own) {
    return router.createUrlTree(['/reports/team', cycleId, rateeId]);
  }
  if (view === 'team' && own) {
    return router.createUrlTree(['/reports', cycleId, rateeId]);
  }
  return true;
};
