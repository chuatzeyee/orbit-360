import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  clearBackendMode,
  setBackendMode,
} from '../../core/backend/backend-mode';
import { CanDirective } from './can.directive';

@Component({
  imports: [CanDirective],
  template: `
    <button *appCan="'policiesAlwaysLinked'" id="reset">Reset</button>
    <a *appCan="'workspaces'" id="switch">All workspaces</a>
  `,
})
class Host {}

describe('CanDirective', () => {
  afterEach(() => clearBackendMode());

  function drawn(): { reset: boolean; switcher: boolean } {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    return {
      reset: !!host.querySelector('#reset'),
      switcher: !!host.querySelector('#switch'),
    };
  }

  it('draws in the demonstration what the demonstration can do, and nothing of workspaces', () => {
    expect(drawn()).toEqual({ reset: true, switcher: false });
  });

  it('draws in a tab of the platform what the platform can do, and nothing of the demonstration', () => {
    setBackendMode('platform');
    expect(drawn()).toEqual({ reset: false, switcher: true });
  });

  it('follows the mode while the page is open', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    setBackendMode('platform');
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('#reset')).toBeNull();
    expect(host.querySelector('#switch')).not.toBeNull();
  });
});
