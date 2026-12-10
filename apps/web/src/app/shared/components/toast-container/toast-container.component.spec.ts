import { TestBed } from '@angular/core/testing';
import { ToastService } from '../../services/toast.service';
import { standInForResizeObserver } from './resize-observer.stand-in';
import { ToastContainerComponent } from './toast-container.component';

describe('toast container', () => {
  function render() {
    const stack = standInForResizeObserver();
    const fixture = TestBed.createComponent(ToastContainerComponent);
    const service = TestBed.inject(ToastService);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    document.body.appendChild(host);
    const toasts = () => {
      fixture.detectChanges();
      return Array.from(host.querySelectorAll<HTMLElement>('.toast'));
    };
    return { service, host, toasts, stack, fixture };
  }

  const room = () => document.documentElement.style.getPropertyValue('--toasts-h');

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('a confirmation is a status with an icon and one sentence', () => {
    const { service, toasts } = render();
    service.confirm('154 e-mail addresses copied.');
    const [toast] = toasts();
    expect(toast.getAttribute('role')).toBe('status');
    expect(toast.querySelector('svg use')?.getAttribute('href')).toBe('#i-check');
    expect(toast.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(toast.querySelector('p')?.textContent?.trim()).toBe('154 e-mail addresses copied.');
    expect(toast.querySelector('button')).toBeNull();
  });

  it('a failure is an alert that stays until closed by a button named "Close"', () => {
    const { service, toasts } = render();
    service.fail('The export could not be started. Try again.');
    const [toast] = toasts();
    expect(toast.getAttribute('role')).toBe('alert');
    expect(toast.querySelector('svg use')?.getAttribute('href')).toBe('#i-warning');
    const close = toast.querySelector('button') as HTMLButtonElement;
    expect(close.getAttribute('aria-label')).toBe('Close');
    vi.advanceTimersByTime(60_000);
    expect(toasts()).toHaveLength(1);
    close.click();
    expect(toasts()).toHaveLength(0);
  });

  it('a confirmation does not leave while the pointer is on it', () => {
    const { service, toasts } = render();
    service.confirm('Copied.');
    toasts()[0].dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(60_000);
    expect(toasts()).toHaveLength(1);
    toasts()[0].dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(5000);
    expect(toasts()).toHaveLength(0);
  });

  it('a toast does not leave while focus is on it', () => {
    const { service, toasts } = render();
    service.confirm('Copied.');
    toasts()[0].dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    vi.advanceTimersByTime(60_000);
    expect(toasts()).toHaveLength(1);
    toasts()[0].dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    vi.advanceTimersByTime(5000);
    expect(toasts()).toHaveLength(0);
  });

  it('shows three at most, the newest lowest', () => {
    const { service, toasts } = render();
    for (const text of ['One.', 'Two.', 'Three.', 'Four.']) service.fail(text);
    expect(toasts().map((toast) => toast.querySelector('p')?.textContent?.trim())).toEqual([
      'Two.',
      'Three.',
      'Four.',
    ]);
  });

  it('a name or a sentence that looks like markup is shown as text', () => {
    const { service, toasts } = render();
    service.confirm('<b>Copied</b>');
    expect(toasts()[0].querySelector('p')?.textContent).toContain('<b>Copied</b>');
    expect(toasts()[0].querySelector('b')).toBeNull();
  });

  // What the outlet adds so that the stack never covers a control that has focus. That
  // the page really keeps the room is asserted by the gallery's browser check.
  it('tells the page how tall the stack stands, and that it has gone', () => {
    const { service, toasts, stack } = render();
    expect(room()).toBe('');
    service.fail('The export could not be started. Try again.');
    toasts();
    stack.resizeTo(96);
    expect(room()).toBe('96px');
    stack.resizeTo(0);
    expect(room()).toBe('');
  });

  function aControl(tag = 'button') {
    const control = document.body.appendChild(document.createElement(tag));
    control.scrollIntoView = vi.fn();
    return control;
  }

  it('brings the control that has focus clear of a stack that has grown', () => {
    const { service, toasts, stack } = render();
    const button = aControl();
    button.focus();
    service.fail('The export could not be started. Try again.');
    toasts();
    stack.resizeTo(96);
    expect(button.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('brings a control clear when it takes focus while a toast stands: all of a text area, not only its caret', () => {
    const { service, toasts } = render();
    const area = aControl('textarea');
    service.fail('The export could not be started. Try again.');
    toasts();
    area.focus();
    expect(area.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('leaves the page to the browser while no toast stands', () => {
    const { stack } = render();
    const button = aControl();
    button.focus();
    stack.resizeTo(0);
    expect(button.scrollIntoView).not.toHaveBeenCalled();
  });

  it('leaves the page where it is when the main region has focus, as after a move to another page', () => {
    // A region that took focus by script is not a control, and is taller than any room.
    const { service, toasts, stack } = render();
    const main = aControl('main');
    main.tabIndex = -1;
    main.focus();
    service.confirm('The cycle was created.');
    toasts();
    stack.resizeTo(96);
    expect(document.activeElement).toBe(main);
    expect(main.scrollIntoView).not.toHaveBeenCalled();
  });

  it('leaves the page where it is when nothing on it has focus, or a toast has it', () => {
    const { service, toasts, stack } = render();
    document.body.scrollIntoView = vi.fn();
    service.fail('The export could not be started. Try again.');
    const close = toasts()[0].querySelector('button') as HTMLButtonElement;
    close.scrollIntoView = vi.fn();
    stack.resizeTo(96);
    close.focus();
    expect(document.body.scrollIntoView).not.toHaveBeenCalled();
    expect(close.scrollIntoView).not.toHaveBeenCalled();
  });

  it('stops telling the page when the outlet goes', () => {
    const { stack, fixture } = render();
    stack.resizeTo(96);
    fixture.destroy();
    expect(stack.observing()).toBe(false);
    expect(room()).toBe('');
  });
});
