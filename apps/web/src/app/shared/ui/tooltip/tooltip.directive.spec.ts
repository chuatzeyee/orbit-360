import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TooltipDirective } from './tooltip.directive';

@Component({
  imports: [TooltipDirective],
  template: `<button type="button" [appTooltip]="text()" aria-label="Copy">c</button>`,
})
class HostComponent {
  readonly text = signal('Copy e-mail addresses');
}

describe('tooltip', () => {
  let button: HTMLButtonElement;
  let destroy: () => void;
  let setText: (text: string) => void;

  const bubble = () => button.querySelector<HTMLElement>('[role="tooltip"]');

  beforeEach(() => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    document.body.appendChild(fixture.nativeElement);
    button = fixture.nativeElement.querySelector('button');
    destroy = () => fixture.destroy();
    setText = (text) => {
      fixture.componentInstance.text.set(text);
      fixture.detectChanges();
    };
  });

  afterEach(() => {
    destroy();
    vi.useRealTimers();
  });

  it('shows nothing before 400 ms of hover, and its text after', () => {
    button.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(399);
    expect(bubble()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(bubble()?.textContent).toBe('Copy e-mail addresses');
  });

  it('shows nothing if the pointer leaves before 400 ms', () => {
    button.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(200);
    button.dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(400);
    expect(bubble()).toBeNull();
  });

  it('is shown at once on focus, and goes when focus leaves', () => {
    button.focus();
    expect(bubble()).not.toBeNull();
    button.blur();
    expect(bubble()).toBeNull();
  });

  it('stays while the pointer is on the bubble', () => {
    button.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(400);
    // The bubble is inside its host, so the pointer has not left the host.
    bubble()?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
    vi.advanceTimersByTime(5000);
    expect(bubble()).not.toBeNull();
    button.dispatchEvent(new MouseEvent('mouseleave'));
    expect(bubble()).toBeNull();
  });

  it('stays while either the pointer or focus is on its host', () => {
    button.focus();
    button.dispatchEvent(new MouseEvent('mouseenter'));
    button.dispatchEvent(new MouseEvent('mouseleave'));
    expect(bubble()).not.toBeNull();
  });

  it('closes on Escape without moving focus', () => {
    button.focus();
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    button.dispatchEvent(escape);
    expect(bubble()).toBeNull();
    expect(document.activeElement).toBe(button);
    // The key is used up, so that a dialog behind the tooltip stays open.
    expect(escape.defaultPrevented).toBe(true);
  });

  it('leaves Escape alone when it is not showing', () => {
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    button.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(false);
  });

  it('is a tooltip to assistive technology', () => {
    button.focus();
    expect(bubble()?.getAttribute('role')).toBe('tooltip');
  });

  it('accepts text only: markup is shown as the characters it is', () => {
    setText('<a href="/x">link</a>');
    button.focus();
    expect(bubble()?.textContent).toBe('<a href="/x">link</a>');
    expect(bubble()?.querySelector('a')).toBeNull();
  });

  it('follows its text while it is showing', () => {
    button.focus();
    setText('Copied');
    expect(bubble()?.textContent).toBe('Copied');
    expect(button.querySelectorAll('[role="tooltip"]')).toHaveLength(1);
  });

  it('goes when its text becomes nothing while it is showing', () => {
    button.focus();
    setText('');
    expect(bubble()).toBeNull();
  });

  it('shows nothing when it has no text', () => {
    setText('');
    button.focus();
    expect(bubble()).toBeNull();
  });

  it('is removed with its host', () => {
    button.focus();
    destroy();
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });
});
