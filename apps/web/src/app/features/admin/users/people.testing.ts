import type {
  DirectoryPersonRef,
  IsoDateTime,
  OrgUnit,
  OrgUnitId,
  OrgUnitLevel,
  OrgUnitRef,
  Page,
  PeopleDirectoryOverview,
  PersonAllowedActions,
  PersonDetail,
  PersonSummary,
  UserId,
  UserRole,
} from '@orbit360/contract';

// What the specs of the people directory share, and what its browser captures are
// answered with: the worked example (Farah manages Aisha; Aisha
// manages Ben, Chet, Devi and Ethan), as the contract sends it. Test sources only. It
// imports types alone, so a script can load it as it stands.

export const userId = (n: number): UserId =>
  `0d000000-0000-4000-8000-${String(n).padStart(12, '0')}` as UserId;

export const orgUnitId = (n: number): OrgUnitId =>
  `0e000000-0000-4000-8000-${String(n).padStart(12, '0')}` as OrgUnitId;

/** An entry of the organisation list as it names a person's place. */
export function anOrgRef(
  n: number,
  name: string,
  code: string,
  isActive = true,
): OrgUnitRef {
  return { id: orgUnitId(n), name, code, isActive };
}

// The example of an earlier decision: DELIVERY holds Infrastructure (INF), which holds Services (SVC);
// Human Resources (HRD) is another Division; Legacy (LEG) is retired.
export const DELIVERY = anOrgRef(1, 'DELIVERY', 'DELIVERY');
export const INF = anOrgRef(2, 'Infrastructure', 'INF');
export const SVC = anOrgRef(3, 'Services', 'SVC');
export const HRD = anOrgRef(4, 'Human Resources', 'HRD');
export const LEGACY = anOrgRef(5, 'Legacy', 'LEG', false);
export const PLATFORMS = anOrgRef(6, 'Platforms', 'PLT');
export const OLD_BRANCH = anOrgRef(7, 'Old Branch', 'OLD', false);
export const TALENT = anOrgRef(8, 'Talent', 'TAL');

/** An entry as an administrator is sent it. */
export function anOrgUnit(
  ref: OrgUnitRef,
  level: OrgUnitLevel,
  parent: OrgUnitRef | null,
  extra: Partial<OrgUnit> = {},
): OrgUnit {
  return {
    ...ref,
    level,
    parentId: parent?.id ?? null,
    externalId: null,
    peopleCount: 0,
    childCount: 0,
    updatedAt: '2026-11-29T01:00:00.000Z' as IsoDateTime,
    ...extra,
  };
}

/** The whole list, in the order the route sends it. */
export const ORGANISATION: readonly OrgUnit[] = [
  anOrgUnit(DELIVERY, 'DIVISION', null, { peopleCount: 4, childCount: 3 }),
  anOrgUnit(INF, 'BRANCH', DELIVERY, { peopleCount: 3, childCount: 1 }),
  anOrgUnit(SVC, 'UNIT', INF, { peopleCount: 2 }),
  anOrgUnit(OLD_BRANCH, 'BRANCH', DELIVERY),
  anOrgUnit(PLATFORMS, 'BRANCH', DELIVERY),
  anOrgUnit(HRD, 'DIVISION', null, { peopleCount: 1, childCount: 1 }),
  anOrgUnit(TALENT, 'BRANCH', HRD),
  anOrgUnit(LEGACY, 'DIVISION', null, { peopleCount: 1 }),
];

export function aRef(
  n: number,
  displayName: string,
  division: OrgUnitRef | null = DELIVERY,
  isActive = true,
): DirectoryPersonRef {
  return {
    id: userId(n),
    displayName,
    username: displayName
      .toLowerCase()
      .replace(/^dr /, '')
      .replace(/[^a-z]+/g, '.'),
    division,
    isActive,
  };
}

export const FARAH = aRef(1, 'Dr Farah Inglis', DELIVERY);
export const AISHA = aRef(2, 'Aisha Redfern', DELIVERY);
export const BEN = aRef(3, 'Ben Thorne', DELIVERY);
export const CHET = aRef(4, 'Chet Lyle', DELIVERY);
export const DEVI = aRef(5, 'Devi Norwood', HRD);
export const ETHAN = aRef(6, 'Ethan Ward', null);
export const KUMAR = aRef(7, 'Kumar Penhale', LEGACY, false);

export function aSummary(
  ref: DirectoryPersonRef,
  extra: Partial<PersonSummary> = {},
): PersonSummary {
  return {
    ...ref,
    email: `${ref.username}@example.org`,
    jobTitle: 'Engineer',
    role: 'STAFF',
    manager: AISHA,
    ...extra,
  };
}

/** The directory as its first page shows it. */
export const PEOPLE: readonly PersonSummary[] = [
  aSummary(AISHA, { role: 'MANAGER', jobTitle: 'Team lead', manager: FARAH }),
  aSummary(BEN),
  aSummary(CHET, { jobTitle: null }),
  aSummary(DEVI, { manager: KUMAR }),
  aSummary(ETHAN, { manager: null }),
  aSummary(FARAH, {
    role: 'HR_ADMIN',
    jobTitle: 'Head of department',
    manager: null,
  }),
];

export function aPage(
  items: readonly PersonSummary[] = PEOPLE,
  total = items.length,
  page = 1,
): Page<PersonSummary> {
  return { items, total, page, pageSize: 20 };
}

/** Twenty people, as one full page of a longer list holds. */
export function twenty(): readonly PersonSummary[] {
  return Array.from({ length: 20 }, (_, i) =>
    aSummary(aRef(100 + i, `Person ${String(i + 1).padStart(2, '0')}`)),
  );
}

export function anOverview(
  creatableRoles: readonly UserRole[] = ['MANAGER', 'STAFF'],
): PeopleDirectoryOverview {
  return {
    totalCount: 312,
    deactivatedCount: 4,
    divisions: [DELIVERY, HRD, LEGACY],
    creatableRoles,
  };
}

/** What an HR administrator may do to an account that holds Staff or Manager. */
export const MANAGEABLE: PersonAllowedActions = {
  canChangeDetails: true,
  assignableRoles: ['MANAGER'],
  canDeactivate: true,
  canReactivate: false,
  canResetPassword: true,
  canUnlock: false,
};

/** What an HR administrator may do to an administrator's account, their own included: nothing. */
export const NOT_MANAGEABLE: PersonAllowedActions = {
  canChangeDetails: false,
  assignableRoles: [],
  canDeactivate: false,
  canReactivate: false,
  canResetPassword: false,
  canUnlock: false,
};

/** Ben Thorne in full, as an HR administrator is sent him: Aisha is his manager; he is in DELIVERY, Infrastructure, Services. */
export function aDetail(extra: Partial<PersonDetail> = {}): PersonDetail {
  return {
    ...aSummary(BEN),
    branch: INF,
    unit: SVC,
    directReports: [],
    directReportCount: 0,
    isLocked: false,
    passwordIsTemporary: false,
    updatedAt: '2026-11-26T01:00:00.000Z' as IsoDateTime,
    allowedActions: MANAGEABLE,
    ...extra,
  };
}

/** Aisha Redfern, who manages four people and reports to Farah. */
export function aManagerDetail(
  extra: Partial<PersonDetail> = {},
): PersonDetail {
  return aDetail({
    ...aSummary(AISHA, {
      role: 'MANAGER',
      jobTitle: 'Team lead',
      manager: FARAH,
    }),
    directReports: [BEN, CHET, DEVI, ETHAN],
    directReportCount: 4,
    ...extra,
  });
}
