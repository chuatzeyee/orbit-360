/**
 * Orbit wire contract: enumerations of people, access and the organisation list. Re-exported by enums.ts, whose comment gives the
 * rules every enumeration follows.
 */

/**
 * Role: one of four hierarchical access levels recorded for each user, from
 * most to least privileged. `SUPER_ADMIN` additionally controls accounts and
 * roles; `HR_ADMIN` runs surveys, cycles, reports and exports; `MANAGER` and
 * `STAFF` are everyone else. A role is an access level, not a relationship:
 * who someone's manager is comes from the reporting line. Stored.
 */
export const USER_ROLES = [
  'SUPER_ADMIN',
  'HR_ADMIN',
  'MANAGER',
  'STAFF',
] as const;
export type UserRole = (typeof USER_ROLES)[number];
export function isUserRole(value: unknown): value is UserRole {
  return (
    typeof value === 'string' &&
    (USER_ROLES as readonly string[]).includes(value)
  );
}

/**
 * Sign-in provider: the mechanism that establishes who is making a request.
 * `LOCAL` is a username and password held by the product, the only provider
 * built. `SSO` is single sign-on through an outside identity provider: it is
 * declared so that the seam is complete, and selecting it stops the service
 * from starting until the provider is finished. `DEMO` is the demonstration's
 * own: there is no credential, and a visitor chooses one of the invented
 * people from a list. `GOOGLE` is the platform's: a person signs in with a
 * Google account and the product keeps no credential. Reported by the public
 * configuration and acted on by nothing outside identity. Not stored.
 */
export const SIGN_IN_PROVIDERS = ['LOCAL', 'SSO', 'DEMO', 'GOOGLE'] as const;
export type SignInProvider = (typeof SIGN_IN_PROVIDERS)[number];
export function isSignInProvider(value: unknown): value is SignInProvider {
  return (
    typeof value === 'string' &&
    (SIGN_IN_PROVIDERS as readonly string[]).includes(value)
  );
}

/**
 * Outcome of one row of the people import when it is checked.
 * `WOULD_CREATE`: the username belongs to nobody. `WOULD_CHANGE`: it belongs
 * to an active person and at least one value differs. `NO_CHANGE`: every value
 * is the same. `IN_ERROR`: the row breaks a rule, and the file cannot be
 * imported. Derived.
 */
export const PEOPLE_IMPORT_ROW_OUTCOMES = [
  'WOULD_CREATE',
  'WOULD_CHANGE',
  'NO_CHANGE',
  'IN_ERROR',
] as const;
export type PeopleImportRowOutcome =
  (typeof PEOPLE_IMPORT_ROW_OUTCOMES)[number];
export function isPeopleImportRowOutcome(
  value: unknown,
): value is PeopleImportRowOutcome {
  return (
    typeof value === 'string' &&
    (PEOPLE_IMPORT_ROW_OUTCOMES as readonly string[]).includes(value)
  );
}

/**
 * Which people a list of the directory holds, by the state of their accounts. `ACTIVE`: people who can sign in; what a list holds unless
 * asked otherwise. `DEACTIVATED`: people who have been deactivated. `ALL`:
 * both. A value of a filter only: whether one person is active is the boolean
 * `isActive`. Derived.
 */
export const PERSON_STATUS_FILTERS = ['ACTIVE', 'DEACTIVATED', 'ALL'] as const;
export type PersonStatusFilter = (typeof PERSON_STATUS_FILTERS)[number];
export function isPersonStatusFilter(
  value: unknown,
): value is PersonStatusFilter {
  return (
    typeof value === 'string' &&
    (PERSON_STATUS_FILTERS as readonly string[]).includes(value)
  );
}

/**
 * The level of an entry of the organisation list: a
 * Division has no parent, a Branch a Division, a Unit a
 * Branch. Stored.
 */
export const ORG_UNIT_LEVELS = ['DIVISION', 'BRANCH', 'UNIT'] as const;
export type OrgUnitLevel = (typeof ORG_UNIT_LEVELS)[number];
export function isOrgUnitLevel(value: unknown): value is OrgUnitLevel {
  return (
    typeof value === 'string' &&
    (ORG_UNIT_LEVELS as readonly string[]).includes(value)
  );
}
