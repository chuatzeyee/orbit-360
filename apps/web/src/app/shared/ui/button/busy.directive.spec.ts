import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BusyDirective } from './busy.directive';

@Component({
  imports: [BusyDirective],
  template: `<button type="button" class="btn primary" [appBusy]="busy()" (click)="clicks.set(clicks() + 1)">
    Save draft
  </button>`,
})
class HostComponent {
  readonly busy = signal(false);
  readonly clicks = signal(0);
}

describe('busy button', () => {
  function render(busy: boolean) {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.busy.set(busy);
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    return { button, host: fixture.componentInstance };
  }

  it('reports that it is busy', () => {
    expect(render(true).button.getAttribute('aria-busy')).toBe('true');
  });

  it('cannot be activated again while busy', () => {
    const { button, host } = render(true);
    button.click();
    button.click();
    expect(host.clicks()).toBe(0);
  });

  it('keeps its label and stays focusable', () => {
    const { button } = render(true);
    expect(button.textContent?.trim()).toBe('Save draft');
    expect(button.disabled).toBe(false);
  });

  it('is an ordinary button when it is not busy', () => {
    const { button, host } = render(false);
    expect(button.hasAttribute('aria-busy')).toBe(false);
    button.click();
    expect(host.clicks()).toBe(1);
  });
});
