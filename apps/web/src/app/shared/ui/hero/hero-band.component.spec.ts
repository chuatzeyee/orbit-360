import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HeroBandComponent } from './hero-band.component';

@Component({
  imports: [HeroBandComponent],
  template: `<app-hero-band [art]="art()"><h1>Good morning, Barnaby</h1></app-hero-band>`,
})
class HostComponent {
  readonly art = signal(false);
}

describe('HeroBandComponent', () => {
  function render(art: boolean) {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.art.set(art);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('app-hero-band') as HTMLElement;
  }

  it('holds what it is given and brings no heading of its own', () => {
    const band = render(false);

    expect(band.classList.contains('hero-band')).toBe(true);
    expect(Array.from(band.querySelectorAll('h1'), (h) => h.textContent)).toEqual(['Good morning, Barnaby']);
    expect(band.querySelector('app-orbit')).toBeNull();
  });

  it('crops a decorative Orbit at its right edge when asked', () => {
    const orbit = render(true).querySelector('app-orbit.hero-art');

    expect(orbit).not.toBeNull();
    expect(orbit?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
