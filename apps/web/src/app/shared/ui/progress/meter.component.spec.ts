import { TestBed } from '@angular/core/testing';
import { MeterComponent } from './meter.component';

describe('meter', () => {
  function render(inputs: Record<string, unknown>) {
    const fixture = TestBed.createComponent(MeterComponent);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('draws a share from 0 to 100 as the one bar', () => {
    const host = render({ value: 63.2 });
    expect(host.classList.contains('meter')).toBe(true);
    expect(host.style.getPropertyValue('--v')).toBe('63.2');
    expect(host.querySelectorAll('i')).toHaveLength(1);
  });

  it('holds the share between 0 and 100', () => {
    expect(render({ value: 140 }).style.getPropertyValue('--v')).toBe('100');
    expect(render({ value: -3 }).style.getPropertyValue('--v')).toBe('0');
  });

  it('standing alone, is a picture whose label says the figure', () => {
    const host = render({ value: 63, label: '63% of responses are in' });
    expect(host.getAttribute('role')).toBe('img');
    expect(host.getAttribute('aria-label')).toBe('63% of responses are in');
    expect(host.hasAttribute('aria-hidden')).toBe(false);
  });

  it('beside its figure in text, is hidden from assistive technology', () => {
    const host = render({ value: 63 });
    expect(host.getAttribute('aria-hidden')).toBe('true');
    expect(host.hasAttribute('role')).toBe(false);
    expect(host.hasAttribute('aria-label')).toBe(false);
  });
});
