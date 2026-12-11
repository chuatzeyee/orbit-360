import type {
  OrgUnitRef,
  PersonDetail,
  PersonSummary,
} from '@orbit360/contract';
import { organisationOrgUnitMapper, userAccountRules } from '@orbit360/engine';
import { notFound } from '../../answers';
import { byName, byText } from '../../query';
import type { ReadState, UserRow } from '../state';
import { directoryRefOf, orgUnitOf, userOf } from './people';

/**
 * The people directory as administrators read it: one row of the list, and
 * one person in full. There is no credential in the demonstration, so nobody
 * is ever locked and no password is ever temporary; the two controls that
 * act on a credential are never offered.
 */

/** How many direct reports an answer about a person lists. */
export const DIRECT_REPORTS_LISTED = 50;

/** An entry of the organisation list as it names a person's place, or `null`. */
function placeRefOf(state: ReadState, id: string | null): OrgUnitRef | null {
  const entry = orgUnitOf(state, id);
  return entry && organisationOrgUnitMapper.toOrgUnitRef(entry);
}

/** The person with the identifier, or the refusal for nobody. */
export function personOf(state: ReadState, id: string): UserRow {
  const person = userOf(state, id);
  if (!person) {
    throw notFound();
  }
  return person;
}

/** One row of the people list. The recorded manager is kept and marked when deactivated. */
export function personSummaryOf(
  state: ReadState,
  user: UserRow,
): PersonSummary {
  const manager = userOf(state, user.managerId);
  return {
    ...directoryRefOf(state, user),
    email: user.email,
    jobTitle: user.jobTitle,
    role: user.role,
    manager: manager ? directoryRefOf(state, manager) : null,
  };
}

/** One person in full, as `reader` is sent them. */
export function personDetailOf(
  state: ReadState,
  user: UserRow,
  reader: UserRow,
): PersonDetail {
  const reports = state.users
    .filter(({ managerId }) => managerId === user.id)
    .sort((a, b) => byName(a.displayName, b.displayName) || byText(a.id, b.id));
  const allowed = userAccountRules.allowedActions(reader, {
    id: user.id,
    role: user.role,
    isActive: user.isActive,
    isLocked: false,
  });
  return {
    ...personSummaryOf(state, user),
    branch: placeRefOf(state, user.branchId),
    unit: placeRefOf(state, user.unitId),
    directReports: reports
      .slice(0, DIRECT_REPORTS_LISTED)
      .map((report) => directoryRefOf(state, report)),
    directReportCount: reports.length,
    isLocked: false,
    passwordIsTemporary: false,
    updatedAt: user.updatedAt,
    // No password exists to reset, so the control is not offered.
    allowedActions: { ...allowed, canResetPassword: false },
  };
}
