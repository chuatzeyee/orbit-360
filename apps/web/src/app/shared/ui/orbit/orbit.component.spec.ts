import { TestBed } from '@angular/core/testing';
import { OrbitComponent } from './orbit.component';

function render(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(OrbitComponent);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const arcs = Array.from(host.querySelectorAll('circle.arc'));
  return { host, svg: host.querySelector('svg') as SVGElement, arcs };
}

describe('OrbitComponent', () => {
  it("draws four arcs of 64 degrees, self at 12 o'clock, then manager, peers and direct reports", () => {
    const { arcs } = render();

    expect(
      arcs.map((arc) => arc.getAttribute('class')?.match(/g-(\w+)/)?.[1]),
    ).toEqual(['self', 'manager', 'peer', 'report']);
    expect(arcs.map((arc) => arc.getAttribute('stroke-dashoffset'))).toEqual([
      '32',
      '-58',
      '-148',
      '-238',
    ]);
    expect(
      arcs.every((arc) => arc.getAttribute('stroke-dasharray') === '64 296'),
    ).toBe(true);
  });

  it('is decoration, hidden from assistive technology, without a label', () => {
    const { svg } = render();

    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('role')).toBeNull();
  });

  it('is an image with that name when it has a label', () => {
    const { svg } = render({
      label: 'Who responded: 3 groups counted, direct reports withheld',
    });

    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe(
      'Who responded: 3 groups counted, direct reports withheld',
    );
    expect(svg.getAttribute('aria-hidden')).toBeNull();
  });

  it('draws a withheld group dotted, in rose', () => {
    const { arcs } = render({ withheld: ['report'] });

    expect(arcs[3].classList.contains('withheld')).toBe(true);
    expect(arcs[3].getAttribute('stroke-dasharray')).toMatch(/^1\.5 5\.5 /);
    expect(
      arcs.slice(0, 3).some((arc) => arc.classList.contains('withheld')),
    ).toBe(false);
  });

  it('in the data variant, draws each arc as long as its share, on a track, and nothing for none', () => {
    const { host, arcs } = render({
      variant: 'data',
      fill: { self: 1, manager: 0.5, peer: 0 },
    });

    expect(host.querySelectorAll('circle.track')).toHaveLength(4);
    expect(arcs[0].getAttribute('stroke-dasharray')).toBe('64 296');
    expect(arcs[1].getAttribute('stroke-dasharray')).toBe('32 328');
    expect(arcs[2].classList.contains('empty')).toBe(true);
    expect(arcs[3].classList.contains('empty')).toBe(true);
  });

  it('keeps a share within 0 and 1', () => {
    const { arcs } = render({
      variant: 'data',
      fill: { self: 3, manager: -1 },
    });

    expect(arcs[0].getAttribute('stroke-dasharray')).toBe('64 296');
    expect(arcs[1].classList.contains('empty')).toBe(true);
  });

  it('takes its size, and draws in only when asked', () => {
    const drawn = render({ size: 30 });
    expect(drawn.host.style.width).toBe('30px');
    expect(drawn.host.classList.contains('draw')).toBe(true);

    expect(render({ draw: false }).host.classList.contains('draw')).toBe(false);
  });
});
