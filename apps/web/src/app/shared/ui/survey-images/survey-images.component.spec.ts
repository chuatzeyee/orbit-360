import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SurveyImage, SurveyImageId } from '@orbit360/contract';
import {
  OPENS_FULL_SIZE,
  SurveyImagesComponent,
  type SurveyImagesSize,
} from './survey-images.component';
import { aPicture } from './testing';

@Component({
  imports: [SurveyImagesComponent],
  template: `<app-survey-images [images]="images()" [size]="size()" />`,
})
class HostComponent {
  readonly images = signal<readonly SurveyImage[]>([]);
  readonly size = signal<SurveyImagesSize>('full');
}

const MAP = aPicture({
  altText: 'The Collaboration map',
  caption: 'Four things a unit lives by.',
});
const QUADRANTS = aPicture({
  id: '7e0d2c51-3b9a-4f6e-8d21-5a4c9b0e1f02' as SurveyImageId,
  position: 2,
  revision: 3,
  altText: 'The four quadrants of importance',
  width: 640,
  height: 480,
});

describe('survey pictures', () => {
  function render(
    images: readonly SurveyImage[],
    size: SurveyImagesSize = 'full',
  ) {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.images.set(images);
    fixture.componentInstance.size.set(size);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector(
      'app-survey-images',
    ) as HTMLElement;
  }

  it('shows each picture as a figure, in the order given', () => {
    const host = render([MAP, QUADRANTS]);
    const alts = Array.from(host.querySelectorAll('figure img'), (img) =>
      img.getAttribute('alt'),
    );
    expect(alts).toEqual([
      'The Collaboration map',
      'The four quadrants of importance',
    ]);
  });

  it('asks for each file by its own address, keeping its shape while it loads', () => {
    const img = render([QUADRANTS]).querySelector('img') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe(QUADRANTS.contentUrl);
    expect(img.getAttribute('width')).toBe('640');
    expect(img.getAttribute('height')).toBe('480');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
  });

  it('gives a caption where the picture has one, and none where it has not', () => {
    const figures = render([MAP, QUADRANTS]).querySelectorAll('figure');
    expect(figures[0].querySelector('figcaption')?.textContent?.trim()).toBe(
      'Four things a unit lives by.',
    );
    expect(figures[1].querySelector('figcaption')).toBeNull();
  });

  it('opens a picture at full size in a new tab, and says so to a screen reader', () => {
    const link = render([MAP]).querySelector('figure a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(MAP.contentUrl);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener');
    expect(link.querySelector('img')?.getAttribute('alt')).toBe(
      'The Collaboration map',
    );
    expect(link.querySelector('.vh')?.textContent?.trim()).toBe(
      OPENS_FULL_SIZE,
    );
  });

  it('draws nothing for an item without pictures', () => {
    const host = render([]);
    expect(host.querySelector('figure, img')).toBeNull();
    expect(host.textContent?.trim()).toBe('');
  });

  it('draws the pictures small in the builder, still opening at full size', () => {
    const host = render([MAP], 'small');
    expect(host.classList.contains('small')).toBe(true);
    expect(host.querySelector('a')?.getAttribute('href')).toBe(MAP.contentUrl);
  });
});
