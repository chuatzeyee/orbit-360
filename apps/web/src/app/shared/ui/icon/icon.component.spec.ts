import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TestBed } from '@angular/core/testing';
import { IconSpriteComponent } from './icon-sprite.component';
import { IconComponent, IconSize } from './icon.component';
import { ICON_NAMES, IconName } from './icon-name';

describe('icon', () => {
  function render(
    name: IconName,
    inputs: { size?: IconSize | 'sm' | 'md'; label?: string } = {},
  ) {
    const fixture = TestBed.createComponent(IconComponent);
    fixture.componentRef.setInput('name', name);
    if (inputs.size !== undefined)
      fixture.componentRef.setInput('size', inputs.size);
    if (inputs.label !== undefined)
      fixture.componentRef.setInput('label', inputs.label);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('svg') as SVGElement;
  }

  it('is hidden from assistive technology and refers to its symbol', () => {
    const svg = render('check');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('role')).toBeNull();
    expect(svg.getAttribute('aria-label')).toBeNull();
    expect(svg.classList.contains('ico')).toBe(true);
    expect(svg.querySelector('use')?.getAttribute('href')).toBe('#i-check');
  });

  it('is an image with a name when it is the only label', () => {
    const svg = render('withheld', { label: 'Withheld' });
    expect(svg.getAttribute('aria-hidden')).toBeNull();
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Withheld');
  });

  it('is drawn at 20 pixels, or at the size asked for', () => {
    expect(render('withheld').classList.contains('s20')).toBe(true);
    for (const size of [14, 16, 18, 24, 28, 32] as const) {
      const svg = render('withheld', { size });
      expect(svg.classList.contains(`s${size}`)).toBe(true);
      expect(svg.classList.contains('ico')).toBe(true);
    }
  });

  it("still takes the first build's sizes: sm is 16, md is 20", () => {
    expect(render('withheld', { size: 'sm' }).classList.contains('s16')).toBe(
      true,
    );
    expect(render('withheld', { size: 'md' }).classList.contains('s20')).toBe(
      true,
    );
  });
});

describe('icon sprite', () => {
  const symbols = () => {
    const fixture = TestBed.createComponent(IconSpriteComponent);
    fixture.detectChanges();
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('symbol'),
    );
  };

  it('holds exactly one symbol for each name of the union', () => {
    const ids = symbols().map((symbol) => symbol.id);
    expect(ids.slice().sort()).toEqual(
      ICON_NAMES.map((name) => `i-${name}`).sort(),
    );
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length);
  });

  it('draws every symbol on the 24-pixel grid, with something in it', () => {
    for (const symbol of symbols()) {
      expect(symbol.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(symbol.childElementCount).toBeGreaterThan(0);
    }
  });

  it('is hidden from assistive technology', () => {
    const fixture = TestBed.createComponent(IconSpriteComponent);
    fixture.detectChanges();
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('focusable')).toBe('false');
  });

  it('names every concept of the manifest, in its order', () => {
    const path = join(process.cwd(), 'tools/icons/icons.manifest.json');
    const manifest = existsSync(path)
      ? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>)
      : {};
    expect([...ICON_NAMES]).toEqual(Object.keys(manifest));
  });
});
