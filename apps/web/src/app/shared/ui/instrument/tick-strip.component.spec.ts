import { TestBed } from '@angular/core/testing';
import { TickStripComponent } from './tick-strip.component';

function render(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(TickStripComponent);
  const all = { n: 8, on: 5, ...inputs };
  for (const [key, value] of Object.entries(all))
    fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const ticks = () => Array.from(host.querySelectorAll('i'));
  return {
    host,
    ticks,
    states: () =>
      ticks().map((t) =>
        t.classList.contains('on')
          ? 'on'
          : t.classList.contains('saved')
            ? 'saved'
            : 'off',
      ),
  };
}

describe('tick strip', () => {
  it('is an image named "5 of 8", or by the name it is given', () => {
    const { host } = render();
    expect(host.getAttribute('role')).toBe('img');
    expect(host.getAttribute('aria-label')).toBe('5 of 8');
    expect(
      render({ label: '5 of 8 peers in' }).host.getAttribute('aria-label'),
    ).toBe('5 of 8 peers in');
  });

  it('draws one tick per form, the ones in first, then the saved, then the rest', () => {
    expect(render({ saved: 2 }).states()).toEqual([
      'on',
      'on',
      'on',
      'on',
      'on',
      'saved',
      'saved',
      'off',
    ]);
  });

  it('colours the ticks in the accent, or in the tone it is given', () => {
    expect(render().host.style.getPropertyValue('--tick')).toBe('var(--royal)');
    expect(
      render({ tone: 'report' }).host.style.getPropertyValue('--tick'),
    ).toBe('var(--group-report)');
  });

  it('can be the taller strip of a list row', () => {
    expect(render().host.classList.contains('tall')).toBe(false);
    expect(render({ tall: true }).host.classList.contains('tall')).toBe(true);
  });

  it('never draws more than 60 ticks: a larger count is scaled down, and the name keeps the true figures', () => {
    const strip = render({ n: 120, on: 60, saved: 30 });
    expect(strip.ticks()).toHaveLength(60);
    expect(strip.states().filter((s) => s === 'on')).toHaveLength(30);
    expect(strip.states().filter((s) => s === 'saved')).toHaveLength(15);
    expect(strip.host.getAttribute('aria-label')).toBe('60 of 120');
  });

  it('draws no more ticks than it is asked for, the ones in scaled in proportion', () => {
    const strip = render({ n: 48, on: 12, saved: 6, most: 24 });
    expect(strip.ticks()).toHaveLength(24);
    expect(strip.states().filter((s) => s === 'on')).toHaveLength(6);
    expect(strip.states().filter((s) => s === 'saved')).toHaveLength(3);
  });

  it('draws every tick where the count is within what it is asked for', () => {
    const strip = render({ n: 20, on: 7, most: 24 });
    expect(strip.ticks()).toHaveLength(20);
    expect(strip.states().filter((s) => s === 'on')).toHaveLength(7);
  });

  it('caps what it is asked for at 60 ticks', () => {
    const strip = render({ n: 200, on: 100, most: 120 });
    expect(strip.ticks()).toHaveLength(60);
    expect(strip.states().filter((s) => s === 'on')).toHaveLength(30);
  });

  it('keeps the true figures in the name however few ticks it draws', () => {
    expect(
      render({ n: 48, on: 12, most: 24 }).host.getAttribute('aria-label'),
    ).toBe('12 of 48');
    expect(
      render({
        n: 48,
        on: 12,
        most: 24,
        label: '12 of 48 forms in',
      }).host.getAttribute('aria-label'),
    ).toBe('12 of 48 forms in');
  });

  it('keeps the ticks within the count whatever it is told', () => {
    expect(render({ n: 4, on: 9, saved: 9 }).states()).toEqual([
      'on',
      'on',
      'on',
      'on',
    ]);
    expect(render({ n: 0, on: 0 }).ticks()).toHaveLength(0);
  });
});
