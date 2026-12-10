import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { deckOf } from '../deck/deck-of';
import { NEUE_REPORTS } from '../testing/neue-reports';
import { type ChromeView, chromeView } from './chrome.model';
import { NeueStripComponent } from './neue-strip.component';

const DECK = deckOf(NEUE_REPORTS.full);
const viewOf = (scene: string, was = -1, deck = DECK): ChromeView =>
  chromeView(deck, scene, {
    was,
    playing: false,
    hasMore: false,
    reduced: false,
  });

@Component({
  imports: [NeueStripComponent],
  template: `
    <app-neue-strip
      [view]="view()"
      (page)="asked.push($event)"
      (peek)="peeks.push($event)"
    />
  `,
})
class HostComponent {
  readonly view = signal(viewOf('cover'));
  readonly asked: string[] = [];
  readonly peeks: string[] = [];
}

function draw(scene = 'cover', was = -1) {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.componentInstance.view.set(viewOf(scene, was));
  fixture.detectChanges();
  const strip = (fixture.nativeElement as HTMLElement).querySelector(
    'app-neue-strip',
  ) as HTMLElement;
  const all = (selector: string) =>
    Array.from(strip.querySelectorAll<HTMLElement>(selector));
  const tick = (index: number) =>
    strip.querySelector(`.nv-tick[data-i="${index}"]`) as HTMLElement;
  return {
    fixture,
    strip,
    all,
    tick,
    asked: fixture.componentInstance.asked,
    peeks: fixture.componentInstance.peeks,
    show(next: ChromeView) {
      fixture.componentInstance.view.set(next);
      fixture.detectChanges();
    },
  };
}

describe('NeueStripComponent', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('is a group named by what it holds, with a button for each page of the deck', () => {
    const { strip, all } = draw();
    const ticks = all('button.nv-tick');

    expect(strip.classList.contains('nv-strip')).toBe(true);
    expect(strip.getAttribute('role')).toBe('group');
    expect(strip.getAttribute('aria-label')).toBe(
      'The 15 pages of the report, by chapter',
    );
    expect(ticks).toHaveLength(15);
    expect(ticks.map((tick) => tick.getAttribute('aria-label'))).toEqual(
      DECK.entries.map((entry) => `Page ${entry.index + 1}, ${entry.name}`),
    );
    expect(ticks.every((tick) => tick.querySelector('i.nv-tick__run'))).toBe(
      true,
    );
  });

  it('groups the ticks under the names of their chapters, the last under its own page', () => {
    const { all } = draw();
    const chapters = all('.nv-strip__ch');

    expect(chapters).toHaveLength(DECK.chapters.length);
    expect(
      chapters.map((chapter) => chapter.querySelectorAll('.nv-tick').length),
    ).toEqual(DECK.chapters.map(({ start, end }) => end - start));
    expect(
      all('.nv-strip__name').map((name) => name.textContent?.trim()),
    ).toEqual([
      'Start',
      'The picture',
      'By section',
      'Standouts',
      'In their words',
      'Closing',
    ]);
    expect(chapters[0].classList.contains('nv-is-here')).toBe(true);
  });

  it('marks the page on stage, the pages passed, and keeps one tab stop', () => {
    const { all, tick } = draw('section-2');
    const at = DECK.entries.findIndex((entry) => entry.key === 'section-2');

    expect(tick(at).classList.contains('nv-is-now')).toBe(true);
    expect(tick(at).getAttribute('aria-current')).toBe('page');
    expect(all('.nv-tick.nv-is-now')).toHaveLength(1);
    expect(all('.nv-tick.nv-is-done')).toHaveLength(at);
    expect(all('.nv-tick[tabindex="0"]')).toEqual([tick(at)]);
    expect(all('.nv-strip__ch.nv-is-here')).toHaveLength(1);
  });

  it('asks for the page of a tick, and for the first page of a chapter by its name', () => {
    const { tick, all, asked } = draw();

    tick(8).click();
    all('.nv-strip__name')[2].click();

    expect(asked).toEqual(['standouts', 'section-1']);
  });

  it('says the page of the tick under the pointer or the focus, and nothing once it is left', () => {
    const { tick, strip, peeks } = draw();

    tick(3).dispatchEvent(new Event('pointerover', { bubbles: true }));
    strip.dispatchEvent(new Event('pointerleave'));
    tick(1).dispatchEvent(new Event('focusin', { bubbles: true }));

    expect(peeks).toEqual(['4, Communication', '', '2, How to read this']);
  });

  it('waits a tick in the wave by its distance from the page left, to a limit', () => {
    const { tick } = draw('standouts', 2);

    expect(tick(2).style.getPropertyValue('--nv-n')).toBe('0');
    expect(tick(8).style.getPropertyValue('--nv-n')).toBe('6');
    expect(tick(14).style.getPropertyValue('--nv-n')).toBe('12');
  });

  it('moves the focus with the page when a tick held it', () => {
    const { fixture, tick, show } = draw('cover');
    document.body.append(fixture.nativeElement as HTMLElement);
    tick(0).focus();

    show(viewOf('how-to-read', 0));
    TestBed.tick();

    expect(document.activeElement).toBe(tick(1));
  });

  it('draws the deck of another report when it is given one', () => {
    const { all, show } = draw();

    show(viewOf('cover', -1, deckOf(NEUE_REPORTS.nothingToShow)));

    expect(all('button.nv-tick')).toHaveLength(3);
    expect(
      all('.nv-strip__name').map((name) => name.textContent?.trim()),
    ).toEqual(['Start', 'Closing']);
  });
});
