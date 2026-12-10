import { TestBed } from '@angular/core/testing';
import { NeueTicksComponent } from './neue-ticks.component';

function draw(inputs: Readonly<Record<string, unknown>>): HTMLElement {
  const fixture = TestBed.createComponent(NeueTicksComponent);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('NeueTicksComponent', () => {
  it('is the strip itself: one tick a thing counted, hidden from a reader', () => {
    const host = draw({ n: 5 });

    expect(host.className).toBe('nv-ticks');
    expect(host.getAttribute('aria-hidden')).toBe('true');
    expect(Array.from(host.children, (child) => child.tagName)).toEqual([
      'I',
      'I',
      'I',
      'I',
      'I',
    ]);
    expect(host.querySelectorAll('[data-carry]')).toHaveLength(0);
  });

  it('takes the class of its variant', () => {
    expect(draw({ n: 1, variant: 'tall' }).className).toBe(
      'nv-ticks nv-ticks--tall',
    );
  });

  it('names each tick for the carry when it is given one', () => {
    const host = draw({ n: 3, carry: 'who-2' });

    expect(
      Array.from(host.children, (child) => child.getAttribute('data-carry')),
    ).toEqual(['who-2-0', 'who-2-1', 'who-2-2']);
  });

  it('draws no tick for nothing counted', () => {
    expect(draw({ n: 0 }).children).toHaveLength(0);
  });
});
