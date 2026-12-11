import type { Route } from '@angular/router';
import { readFileSync } from 'node:fs';
import { PEOPLE_ROUTES } from './people.routes';
import { PersonStore } from './person.store';

const paths = (routes: readonly Route[]) => routes.map(({ path }) => path);

describe('the addresses of the people directory', () => {
  it('gives the list, the form for a new person, a person and the form that edits them each an address of its own', () => {
    expect(paths(PEOPLE_ROUTES)).toEqual(['', 'new', 'several', ':userId']);
    expect(paths(PEOPLE_ROUTES[3].children ?? [])).toEqual(['', 'edit']);
  });

  it('declares "new" before ":userId", so that it is never read as a person', () => {
    expect(paths(PEOPLE_ROUTES).indexOf('new')).toBeLessThan(
      paths(PEOPLE_ROUTES).indexOf(':userId'),
    );
  });

  it('the one form is told by its address whether it adds or edits', () => {
    expect(PEOPLE_ROUTES[1].data).toEqual({ mode: 'create' });
    expect(PEOPLE_ROUTES[3].children?.[1].data).toEqual({ mode: 'edit' });
  });

  it('the person’s page and the form that edits them share one store', () => {
    expect(PEOPLE_ROUTES[3].providers).toEqual([PersonStore]);
  });

  it('every page has a title of its own', () => {
    const titles = [
      PEOPLE_ROUTES[0].title,
      PEOPLE_ROUTES[1].title,
      PEOPLE_ROUTES[2].title,
      ...(PEOPLE_ROUTES[3].children ?? []).map(({ title }) => title),
    ];

    expect(titles).toEqual([
      'People',
      'Add person',
      'Add several people',
      'People',
      'Edit details',
    ]);
  });
});

describe('this feature’s entries in the administration routes', () => {
  // Read as written, not loaded: the file also names the routes of other features,
  // whose code is not this spec's to compile.
  const routes = readFileSync(
    'apps/web/src/app/features/admin/admin.routes.ts',
    'utf8',
  );

  it('the first build’s settings page has no address: /admin/settings matches nothing', () => {
    expect(routes).not.toMatch(/path: 'settings'/);
    expect(routes).not.toMatch(/settings\.component/);
  });

  it('the dashboard is at /admin itself, and People is loaded from its own routes file', () => {
    expect(routes).toMatch(
      /path: '',\s+pathMatch: 'full',\s+title: 'Dashboard',\s+loadComponent: \(\) =>\s+import\('\.\/dashboard\/dashboard\.page'\)/,
    );
    expect(routes).toMatch(
      /path: 'users',\s+loadChildren: \(\) =>\s+import\('\.\/users\/people\.routes'\)/,
    );
  });

  it('names none of the first build’s files of this feature', () => {
    expect(routes).not.toMatch(
      /admin-dashboard\.component|user-list\.component|user\.service/,
    );
  });
});
