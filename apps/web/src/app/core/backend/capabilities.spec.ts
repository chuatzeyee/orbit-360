import { TestBed } from '@angular/core/testing';
import type { Route } from '@angular/router';
import { clearBackendMode, setBackendMode } from './backend-mode';
import { CAPABILITIES, can, capabilitiesOf, has } from './capabilities';

describe('what a backend can do', () => {
  afterEach(() => clearBackendMode());

  it('gives the demonstration everything but workspaces', () => {
    expect([...capabilitiesOf('demo')].sort()).toEqual(
      CAPABILITIES.filter((each) => each !== 'workspaces').sort(),
    );
  });

  it('gives the platform workspaces and the report builder, and nothing it has no function for', () => {
    expect([...capabilitiesOf('platform')].sort()).toEqual([
      'templateAuthoring',
      'workspaces',
    ]);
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
    expect(can('demoTools')).toBe(false);
    expect(guard('workspaces')).toBe(true);
  });
});
