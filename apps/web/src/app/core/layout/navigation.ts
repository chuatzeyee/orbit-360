// The one list of destinations.
// An item is listed only when its page exists in the build, works and is not a
// placeholder. A feature adds its row here in the change that adds its page.
// The rail, the phone tab bar and the account menus all read from here: only their
// presentation differs.

import type { UserRole } from '@orbit360/contract';
import type { IconName } from '../../shared/ui';
import { NOTHING_TO_READ, type ReportsToRead } from './report-availability';

export interface Destination {
  /** The words of the item, always shown beside its icon. */
  readonly label: string;
  /** The words under its icon in an administrator's phone tab bar, five tabs wide. */
  readonly short: string;
  /** The area's icon: decorative, since the label is always shown with it. */
  readonly icon: IconName;
  readonly path: string;
  /** Current only on this very address, not on the pages beneath it. */
  readonly exact: boolean;
  /** An administration page, shown to HR administrators and super administrators. */
  readonly admin: boolean;
  /** A tab of its own in the phone tab bar; otherwise it is under More. */
  readonly tab: boolean;
  /** A tab for everyone but administrators, whose five tabs are full: theirs is under More. */
  readonly tabUnlessAdministrator?: boolean;
  /** An administration page for this role alone: site settings are a super administrator's. */
  readonly only?: UserRole;
  /** Offered only while the person has a released report of this kind to read. */
  readonly reading?: keyof ReportsToRead;
}

const DESTINATIONS: readonly Destination[] = [
  {
    label: 'Dashboard',
    short: 'Home',
    icon: 'dashboard',
    path: '/admin',
    exact: true,
    admin: true,
    tab: true,
  },
  {
    label: 'Surveys',
    short: 'Surveys',
    icon: 'survey',
    path: '/admin/surveys',
    exact: false,
    admin: true,
    tab: false,
  },
  {
    label: 'Cycles',
    short: 'Cycles',
    icon: 'cycle',
    path: '/admin/cycles',
    exact: false,
    admin: true,
    tab: true,
  },
  {
    label: 'Reports',
    short: 'Reports',
    icon: 'report',
    path: '/admin/reports',
    exact: false,
    admin: true,
    tab: true,
  },
  // Report templates, report templates: what a report shows and how its figures are worked out.
  {
    label: 'Report templates',
    short: 'Templates',
    icon: 'sections',
    path: '/admin/report-templates',
    exact: false,
    admin: true,
    tab: false,
  },
  {
    label: 'People',
    short: 'People',
    icon: 'people',
    path: '/admin/users',
    exact: false,
    admin: true,
    tab: false,
  },
  {
    label: 'Organisation',
    short: 'Organisation',
    icon: 'department',
    path: '/admin/organisation',
    exact: false,
    admin: true,
    tab: false,
  },
  // Organisation settings: the company's name and logo, the copyright statement, the policies.
  {
    label: 'Organisation settings',
    short: 'Settings',
    icon: 'scale-settings',
    path: '/admin/site-settings',
    exact: false,
    admin: true,
    tab: false,
    only: 'SUPER_ADMIN',
  },
  // Audit trail: not built. It enters with the page.
  // Settings: not built; the first build's placeholder and its route are gone.
  // It enters with the page, which every person reaches from the account menu.
  {
    label: 'My feedback',
    short: 'Feedback',
    icon: 'inbox',
    path: '/survey',
    exact: false,
    admin: false,
    tab: true,
  },
];

// The items for reading reports, shown only to a person with a released report to read,
// whatever their role. A person with both kinds gets one
// item, and the reports page's own switch moves between My reports and Team reports, so
// the same two places are never offered twice.
const MY_REPORTS: Destination = {
  label: 'My reports',
  short: 'My reports',
  icon: 'report-file',
  path: '/reports',
  exact: false,
  admin: false,
  tab: false,
  tabUnlessAdministrator: true,
  reading: 'own',
};

const TEAM_REPORTS: Destination = {
  label: 'Team reports',
  short: 'Team',
  icon: 'group-report',
  path: '/reports/team',
  exact: false,
  admin: false,
  tab: false,
  tabUnlessAdministrator: true,
  reading: 'team',
};

/** Both kinds to read: one item, current on either list and on a report read from them. */
const REPORTS_TO_READ: Destination = {
  label: 'Reports',
  short: 'Reports',
  icon: 'report-file',
  path: '/reports',
  exact: false,
  admin: false,
  tab: false,
  tabUnlessAdministrator: true,
  reading: 'own',
};

/** The same, for an administrator, whose own "Reports" is the administration page. */
const REPORTS_TO_READ_ADMINISTRATOR: Destination = {
  ...REPORTS_TO_READ,
  label: 'My reports',
  short: 'My reports',
};

const EVERY_DESTINATION: readonly Destination[] = [
  ...DESTINATIONS,
  MY_REPORTS,
  TEAM_REPORTS,
];

/** The route data key of the not-found page: on it no item is current, whatever the address. */
export const NOT_FOUND_PAGE = 'notFoundPage';

const ADMINISTRATORS: readonly UserRole[] = ['SUPER_ADMIN', 'HR_ADMIN'];

/** True for the roles that see the administration pages. */
export function isAdministrator(role: UserRole | null): boolean {
  return role !== null && ADMINISTRATORS.includes(role);
}

/**
 * Every destination this person may use, in the order in which it is shown. The report
 * items follow what the person has to read, never their role.
 */
export function navigationFor(
  role: UserRole | null,
  toRead: ReportsToRead = NOTHING_TO_READ,
): readonly Destination[] {
  if (role === null) {
    return [];
  }
  const administrator = isAdministrator(role);
  return [
    ...DESTINATIONS.filter(
      (item) =>
        (!item.admin || administrator) &&
        (item.only === undefined || item.only === role),
    ),
    ...readingItems(toRead, administrator),
  ];
}

/** At most one item for reading reports: the page's switch covers the other list. */
function readingItems(
  toRead: ReportsToRead,
  administrator: boolean,
): readonly Destination[] {
  if (toRead.own && toRead.team) {
    return [administrator ? REPORTS_TO_READ_ADMINISTRATOR : REPORTS_TO_READ];
  }
  if (toRead.own) {
    return [MY_REPORTS];
  }
  return toRead.team ? [TEAM_REPORTS] : [];
}

/** Whether an item is a tab of its own in this person's phone tab bar. */
export function isTab(item: Destination, administrator: boolean): boolean {
  return item.tab || (!!item.tabUnlessAdministrator && !administrator);
}

/**
 * The section an address belongs to, among the items given (by default every one), so
 * that a page two levels down keeps its item current. Where two items both hold the
 * address (My reports and Team reports), the one with the longer path is the closer.
 */
export function currentSection(
  url: string,
  items: readonly Destination[] = EVERY_DESTINATION,
): Destination | undefined {
  const path = url.split(/[?#]/)[0].replace(/\/+$/, '');
  return items
    .filter(
      (item) =>
        path === item.path || (!item.exact && path.startsWith(`${item.path}/`)),
    )
    .reduce<
      Destination | undefined
    >((closest, item) => (!closest || item.path.length > closest.path.length ? item : closest), undefined);
}

/** A person's own first page: the administrators' home, or My feedback. */
export function firstPageFor(role: UserRole | null): string {
  return isAdministrator(role) ? '/admin' : '/survey';
}

/** A destination's name inside a sentence: "My feedback" keeps its capital, "Dashboard" does not. */
export function pageName(label: string | undefined): string {
  if (!label) {
    return 'your first page';
  }
  return label.startsWith('My ') ? label : label.toLowerCase();
}
