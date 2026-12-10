import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UnavailableDirective } from './unavailable.directive';

@Component({
  imports: [UnavailableDirective],
  template: `<button
    type="button"
    class="btn send"
    [appUnavailable]="unavailable()"
    (click)="clicks.set(clicks() + 1)"
    (unavailablePress)="presses.set(presses() + 1)"
  >
    Submit feedback
  </button>`,
})
class HostComponent {
  readonly unavailable = signal(true);
  readonly clicks = signal(0);
  readonly presses = signal(0);
}

describe('unavailable button', () => {
  function render(unavailable: boolean) {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.unavailable.set(unavailable);
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    return { button, host: fixture.componentInstance };
  }

  it('is reported as unavailable', () => {
    expect(render(true).button.getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps its place in the tab order', () => {
    const { button } = render(true);
    expect(button.disabled).toBe(false);
    button.focus();
    expect(document.activeElement).toBe(button);
  });

  it('does not run its action, and says that it was pressed', () => {
    const { button, host } = render(true);
    button.click();
    expect(host.clicks()).toBe(0);
    expect(host.presses()).toBe(1);
  });

  it('is an ordinary button once it is available', () => {
    const { button, host } = render(false);
    expect(button.hasAttribute('aria-disabled')).toBe(false);
    button.click();
    expect(host.clicks()).toBe(1);
    expect(host.presses()).toBe(0);
  });
});
