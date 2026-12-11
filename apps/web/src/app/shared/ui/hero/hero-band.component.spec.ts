import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HeroBandComponent } from './hero-band.component';

@Component({
  imports: [HeroBandComponent],
  template: `<app-hero-band><h1>Good morning, Barnaby</h1></app-hero-band>`,
})
class HostComponent {}

describe('HeroBandComponent', () => {
  it('holds what it is given and brings no heading or ornament of its own', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const band = fixture.nativeElement.querySelector('app-hero-band') as HTMLElement;

    expect(band.classList.contains('hero-band')).toBe(true);
    expect(Array.from(band.querySelectorAll('h1'), (h) => h.textContent)).toEqual(['Good morning, Barnaby']);
    expect(band.children).toHaveLength(1);
  });
});
