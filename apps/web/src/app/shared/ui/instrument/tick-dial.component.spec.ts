import { TestBed } from '@angular/core/testing';
import { DialGroup } from './dial-geometry';
import { TickDialComponent } from './tick-dial.component';

const GROUPS: readonly DialGroup[] = [
  { n: 3, done: 2, tone: 'self' },
  { n: 2, done: 1, tone: 'peer' },
];

function render(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(TickDialComponent);
  const all = { groups: GROUPS, label: '64 percent of forms in', ...inputs };
  for (const [key, value] of Object.entries(all))
    fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  return {
    host,
    svg: () => host.querySelector('svg') as SVGSVGElement,
    ticks: () => Array.from(host.querySelectorAll<SVGLineElement>('line.t')),
    text: (cls: string) =>
      host.querySelector(`text.${cls}`)?.textContent?.trim() ?? null,
  };
}

describe('tick dial', () => {
  it('is an image with the figure in words as its name, and its drawing is hidden', () => {
    const { host, svg } = render();
    expect(host.getAttribute('role')).toBe('img');
    expect(host.getAttribute('aria-label')).toBe('64 percent of forms in');
    expect(svg().getAttribute('aria-hidden')).toBe('true');
  });

  it('is 240 pixels unless told otherwise, and its drawing fills it', () => {
    expect(render().svg().getAttribute('viewBox')).toBe('0 0 240 240');
    const small = render({ size: 160 }).svg();
    expect(small.getAttribute('width')).toBe('160');
    expect(small.getAttribute('height')).toBe('160');
  });

  it('draws one tick per form, the done ones in the group tone and the rest in sunk paper', () => {
    const { ticks } = render();
    expect(ticks()).toHaveLength(5);
    expect(ticks().map((t) => t.classList.contains('on'))).toEqual([
      true,
      true,
      false,
      true,
      false,
    ]);
    expect(ticks()[0].style.stroke).toBe('var(--group-self)');
    expect(ticks()[2].style.stroke).toBe('var(--paper-sunk-2)');
    expect(ticks()[3].style.stroke).toBe('var(--group-peer)');
    expect(ticks().map((t) => t.getAttribute('data-tone'))).toEqual([
      'self',
      'self',
      'self',
      'peer',
      'peer',
    ]);
  });

  it('shows the big figure and its caption at the centre, or neither', () => {
    const dial = render({ big: '64%', small: 'forms in' });
    expect(dial.text('big')).toBe('64%');
    expect(dial.text('small')).toBe('forms in');
    const bare = render();
    expect(bare.text('big')).toBeNull();
    expect(bare.text('small')).toBeNull();
  });

  it('draws the needle and its hub only where there is somewhere to point', () => {
    const { host } = render();
    expect(host.querySelector('.needle')).toBeNull();
    expect(host.querySelector('.hub')).toBeNull();
    const pointed = render({ needleAt: 0.25 });
    const needle = pointed.host.querySelector('line.needle');
    expect(needle?.getAttribute('x1')).toBe('120');
    expect(needle?.getAttribute('x2')).toBe('208');
    expect(pointed.host.querySelector('circle.hub')?.getAttribute('r')).toBe(
      '2.5',
    );
  });

  it('draws the hairline ring inside the band of ticks', () => {
    expect(render().host.querySelector('circle.ring')?.getAttribute('r')).toBe(
      '92',
    );
  });
});
