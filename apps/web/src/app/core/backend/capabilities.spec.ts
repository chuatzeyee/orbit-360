import { TestBed } from '@angular/core/testing';
import type { Route } from '@angular/router';
import { clearBackendMode, setBackendMode } from './backend-mode';
import { CAPABILITIES, can, capabilitiesOf, has } from './capabilities';

describe('what a backend can do', () => {
  afterEach(() => clearBackendMode());

  it('gives the test-only backend everything but what only an account has', () => {
    expect([...capabilitiesOf('fixture')].sort()).toEqual(
      CAPABILITIES.filter(
        (each) => each !== 'workspaces' && each !== 'bulkPeople',
      ).sort(),
    );
  });

  it('gives the platform organisations, adding several people and the report builder, and nothing it has no function for', () => {
    expect([...capabilitiesOf('platform')].sort()).toEqual([
      'bulkPeople',
      'templateAuthoring',
      'workspaces',
    ]);
  });

  it('gives a tab in which nobody is signed in nothing at all', () => {
    expect([...capabilitiesOf('none')]).toEqual([]);
  });

  it('answers for the mode of this tab, as a question and as a route guard', () => {
    const guard = (capability: 'passwords' | 'workspaces') =>
      TestBed.runInInjectionContext(() =>
        has(capability)({} as Route, []),
      );
    expect(can('passwords')).toBe(true);
    expect(guard('workspaces')).toBe(false);
    setBackendMode('platform');
    expect(can('passwords')).toBe(false);
    expect(can('policiesAlwaysLinked')).toBe(false);
    expect(can('bulkPeople')).toBe(true);
    expect(guard('workspaces')).toBe(true);
  });
});
