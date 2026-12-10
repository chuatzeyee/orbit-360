import { TestBed } from '@angular/core/testing';
import {
  BACKDROP_PAUSED,
  PageBackdropComponent,
} from './page-backdrop.component';

function render() {
  const fixture = TestBed.createComponent(PageBackdropComponent);
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement };
}

function hide(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('PageBackdropComponent', () => {
  afterEach(() => {
    hide(false);
    document.documentElement.classList.remove(BACKDROP_PAUSED);
  });

  it('is decoration only: hidden from assistive technology, with no text and nothing to press', () => {
    const { host } = render();

    expect(host.getAttribute('aria-hidden')).toBe('true');
    expect(host.textContent?.trim()).toBe('');
    expect(host.querySelector('a, button, input, [tabindex]')).toBeNull();
  });

  it('keeps within the budget of the design: fewer than 30 nodes', () => {
    const { host } = render();

    expect(host.querySelectorAll('*').length + 1).toBeLessThan(30);
  });

  it('holds the aurora, the cropped Orbit with its four arcs and inner echo, and three ripples', () => {
    const { host } = render();

    expect(host.querySelectorAll('.aurora i')).toHaveLength(4);
    expect(host.querySelectorAll('.orbit-bg .arc')).toHaveLength(4);
    expect(host.querySelector('use.echo')?.getAttribute('href')).toBe(
      '#bd-arcs',
    );
    expect(host.querySelectorAll('.rip')).toHaveLength(3);
  });

  it('pauses every loop while the tab is hidden, and lets them run again when it is shown', () => {
    render();
    const root = document.documentElement;

    hide(true);
    expect(root.classList.contains(BACKDROP_PAUSED)).toBe(true);

    hide(false);
    expect(root.classList.contains(BACKDROP_PAUSED)).toBe(false);
  });

  it('stops listening, and leaves nothing paused, when it is removed', () => {
    const { fixture } = render();
    hide(true);

    fixture.destroy();
    expect(document.documentElement.classList.contains(BACKDROP_PAUSED)).toBe(
      false,
    );
    hide(true);
    expect(document.documentElement.classList.contains(BACKDROP_PAUSED)).toBe(
      false,
    );
  });
});
