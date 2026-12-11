import type { UserRole } from '@orbit360/contract';
import { appRoutes } from '../../app.routes';
import { ADMIN_ROUTES } from '../../features/admin/admin.routes';
import { READER_ROUTES } from '../../features/reports/reader/reader.routes';
import { SURVEY_ROUTES } from '../../features/survey/survey.routes';
import {
  currentSection,
  firstPageFor,
  isTab,
  navigationFor,
} from './navigation';

const labels = (role: UserRole | null) =>
  navigationFor(role).map((item) => item.label);

describe('navigationFor', () => {
  it('gives a member of staff My feedback and no report or administration item', () => {
    expect(labels('STAFF')).toEqual(['My feedback']);
  });

  it('gives a manager the same as a member of staff until reports are released', () => {
    expect(labels('MANAGER')).toEqual(['My feedback']);
  });

  it('gives an HR administrator the administration pages that exist, in order, then My feedback', () => {
    expect(labels('HR_ADMIN')).toEqual([
      'Dashboard',
      'Surveys',
      'Cycles',
      'Reports',
      'Report templates',
      'People',
      'Organisation',
      'My feedback',
    ]);
  });

  it('gives a super administrator the same, and Organisation settings, which is theirs alone', () => {
    expect(labels('SUPER_ADMIN')).toEqual([
      'Dashboard',
      'Surveys',
      'Cycles',
      'Reports',
      'Report templates',
      'People',
      'Organisation',
      'Organisation settings',
      'My feedback',
    ]);
    for (const role of ['HR_ADMIN', 'MANAGER', 'STAFF'] as const) {
      expect(labels(role)).not.toContain('Organisation settings');
    }
  });

  it('gives nobody nothing', () => {
    expect(navigationFor(null)).toEqual([]);
  });

  it('marks the administration pages as such, and My feedback as not', () => {
    const items = navigationFor('HR_ADMIN');

    expect(
      items.filter((item) => item.admin).map((item) => item.label),
    ).toEqual([
      'Dashboard',
      'Surveys',
      'Cycles',
      'Reports',
      'Report templates',
      'People',
      'Organisation',
    ]);
  });

  it('offers the report items only while there is a released report to read, whatever the role', () => {
    const both = { own: true, team: true };

    expect(labels('STAFF')).not.toContain('My reports');
    expect(
      navigationFor('STAFF', { own: true, team: false }).map((i) => i.label),
    ).toEqual(['My feedback', 'My reports']);
    expect(
      navigationFor('STAFF', { own: false, team: true }).map((i) => i.label),
    ).toEqual(['My feedback', 'Team reports']);
    expect(navigationFor('HR_ADMIN', both).map((i) => i.label)).toEqual([
      'Dashboard',
      'Surveys',
      'Cycles',
      'Reports',
      'Report templates',
      'People',
      'Organisation',
      'My feedback',
      'My reports',
    ]);
  });

  it('gives a person with both kinds of report one item for them, never My reports and Team reports side by side', () => {
    const items = navigationFor('MANAGER', { own: true, team: true });

    expect(items.map((item) => item.label)).toEqual(['My feedback', 'Reports']);
    expect(items[1].path).toBe('/reports');
    expect(currentSection('/reports/team', items)).toBe(items[1]);
    expect(currentSection('/reports/team/c-1/u-2', items)).toBe(items[1]);
    expect(currentSection('/reports/c-1/u-1', items)).toBe(items[1]);
  });

  it('gives the report items a tab of their own for everyone but administrators, whose tabs are full', () => {
    const both = { own: true, team: true };
    const staffTabs = navigationFor('STAFF', both).filter((item) =>
      isTab(item, false),
    );
    const adminTabs = navigationFor('HR_ADMIN', both).filter((item) =>
      isTab(item, true),
    );

    expect(staffTabs.map((item) => item.label)).toEqual([
      'My feedback',
      'Reports',
    ]);
    expect(adminTabs.map((item) => item.short)).toEqual([
      'Home',
      'Cycles',
      'Reports',
      'Feedback',
    ]);
  });

  it('lists no page the build does not contain, none that is a placeholder and none that does not work', () => {
    const everyLabel = navigationFor('SUPER_ADMIN', {
      own: true,
      team: true,
    }).map((item) => item.label);

    for (const absent of ['Settings', 'Audit trail', 'My report']) {
      expect(everyLabel).not.toContain(absent);
    }
  });

  it('gives every item an address that matches a configured route', () => {
    // Inside the shell, every page but the sign-in page sits under the one parent that
    // asks for a signed-in person.
    const shell = appRoutes.find((route) => route.path === '');
    const signedIn = shell?.children?.find((route) => route.canActivateChild);
    const prefixes = (signedIn?.children ?? []).map((route) => route.path);
    expect(prefixes).toEqual(
      expect.arrayContaining(['admin', 'survey', 'reports']),
    );

    const address = (prefix: string, path = '') =>
      `/${prefix}/${path}`.replace(/\/$/, '');
    const configured = [
      ...ADMIN_ROUTES.map((route) => address('admin', route.path)),
      ...SURVEY_ROUTES.map((route) => address('survey', route.path)),
      ...READER_ROUTES.map((route) => address('reports', route.path)),
    ];

    for (const item of navigationFor('SUPER_ADMIN', {
      own: true,
      team: true,
    })) {
      expect(configured).toContain(item.path);
    }
  });

  it('names every item in words, in sentence case', () => {
    for (const item of navigationFor('SUPER_ADMIN', {
      own: true,
      team: true,
    })) {
      expect(item.label).toMatch(/^[A-Z][a-z]+( [a-z]+)*$/);
      expect(item.short).toMatch(/^[A-Z][a-z]+( [a-z]+)*$/);
    }
  });

  it('gives every item the icon of its area, drawn beside its words', () => {
    expect(
      Object.fromEntries(
        navigationFor('SUPER_ADMIN').map((item) => [item.label, item.icon]),
      ),
    ).toEqual({
      Dashboard: 'dashboard',
      Surveys: 'survey',
      Cycles: 'cycle',
      Reports: 'report',
      'Report templates': 'sections',
      People: 'people',
      Organisation: 'department',
      'Organisation settings': 'scale-settings',
      'My feedback': 'inbox',
    });
  });

  it('gives the phone tab bar Home, Cycles, Reports and My feedback, and puts the rest under More', () => {
    const items = navigationFor('HR_ADMIN');

    expect(items.filter((item) => item.tab).map((item) => item.short)).toEqual([
      'Home',
      'Cycles',
      'Reports',
      'Feedback',
    ]);
    expect(items.filter((item) => !item.tab).map((item) => item.label)).toEqual(
      ['Surveys', 'Report templates', 'People', 'Organisation'],
    );
  });
});

describe('currentSection', () => {
  const section = (url: string) => currentSection(url)?.label;

  it("names the section of a section's first page", () => {
    expect(section('/admin/surveys')).toBe('Surveys');
    expect(section('/admin/cycles')).toBe('Cycles');
    expect(section('/admin/users')).toBe('People');
    expect(section('/admin/organisation')).toBe('Organisation');
    expect(section('/admin/report-templates')).toBe('Report templates');
    expect(section('/survey')).toBe('My feedback');
  });

  it('keeps the section current on a page two levels down', () => {
    expect(section('/admin/surveys/s-1/edit')).toBe('Surveys');
    expect(section('/admin/report-templates/t-1')).toBe('Report templates');
    expect(section('/admin/cycles/c-1/assignments')).toBe('Cycles');
    expect(section('/survey/a-1/fill')).toBe('My feedback');
  });

  it('matches Dashboard exactly, so that it is not current on every administration page', () => {
    expect(section('/admin')).toBe('Dashboard');
    expect(section('/admin/')).toBe('Dashboard');
    expect(section('/admin/settings')).toBeUndefined();
  });

  it('keeps Team reports current under its own address, and My reports under the rest', () => {
    expect(section('/reports')).toBe('My reports');
    expect(section('/reports/c-1/u-1')).toBe('My reports');
    expect(section('/reports/team')).toBe('Team reports');
    expect(section('/reports/team/c-1/u-2')).toBe('Team reports');
    expect(section('/admin/reports/c-1')).toBe('Reports');
  });

  it('ignores a query and a fragment', () => {
    expect(section('/admin/users?page=2')).toBe('People');
    expect(section('/admin#main')).toBe('Dashboard');
  });

  it('matches whole parts of an address only', () => {
    expect(section('/admin/users-archive')).toBeUndefined();
    expect(section('/surveyor')).toBeUndefined();
    expect(section('/')).toBeUndefined();
  });
});

describe('firstPageFor', () => {
  it("sends an administrator to the administrators' home", () => {
    expect(firstPageFor('HR_ADMIN')).toBe('/admin');
    expect(firstPageFor('SUPER_ADMIN')).toBe('/admin');
  });

  it('sends everyone else to My feedback', () => {
    expect(firstPageFor('STAFF')).toBe('/survey');
    expect(firstPageFor('MANAGER')).toBe('/survey');
    expect(firstPageFor(null)).toBe('/survey');
  });
});
