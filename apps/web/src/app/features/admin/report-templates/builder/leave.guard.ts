import type { CanDeactivateFn } from '@angular/router';
import type { Observable } from 'rxjs';

/** A page that may hold changes not yet saved, and asks before they are left behind. */
export interface MayHoldChanges {
  /** True to leave at once; otherwise the person's answer to the question. */
  confirmLeave(): boolean | Observable<boolean> | Promise<boolean>;
}

/** Leaving the editor with unsaved changes asks for confirmation. */
export const leaveGuard: CanDeactivateFn<MayHoldChanges> = (page) =>
  page.confirmLeave();
