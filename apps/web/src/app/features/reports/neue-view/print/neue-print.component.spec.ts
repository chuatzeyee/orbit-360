import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { deckOf } from '../deck/deck-of';
import type { NeueDeck } from '../deck/deck.types';
import { NEUE_NAV } from '../scene/scene.contract';
import { SceneStore } from '../scene/scene-store';
import { NEUE_REPORTS } from '../testing/neue-reports';
import { TOKENS } from '../testing/scene.testing';
import { standInScenes } from '../testing/scenes.stand-in';
import { NeuePrintComponent } from './neue-print.component';

const report = NEUE_REPORTS.full;

@Component({
  imports: [NeuePrintComponent],
  template: `@if (open()) {
    <app-neue-print [deck]="deck" [store]="store" />
  }`,
})
class HostComponent {
  readonly open = signal(true);
  readonly deck: NeueDeck = deckOf(report);
  readonly store = new SceneStore(
    standInScenes(),
    () => report,
    () => this.deck,
  );
}

async function mounted() {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: NEUE_NAV,
        useValue: {
          goTo: () => undefined,
          motion: { t: TOKENS, reduced: () => false },
          copyright: signal(null),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  await new Promise((done) => setTimeout(done));
  const sheets = () =>
    Array.from(document.body.querySelectorAll('.nv-print .nv-sheet'));
  return { fixture, sheets };
}

describe('Neue on paper', () => {
  afterEach(() => {
    document.body.querySelectorAll('.nv-print').forEach((el) => el.remove());
  });

  it('stands directly under the body, hidden from a reader, and draws nothing until a print begins', async () => {
    const { sheets } = await mounted();
    const host = Array.from(document.body.children).find((el) =>
      el.classList.contains('nv-print'),
    );
    expect(host).toBeInstanceOf(HTMLElement);
    expect(host?.classList.contains('nv-stage')).toBe(true);
    expect(host?.getAttribute('aria-hidden')).toBe('true');
    expect(host?.hasAttribute('inert')).toBe(true);
    expect(sheets()).toHaveLength(0);
  });

  it('draws every page of the deck in order, a page a sheet, for the length of the print', async () => {
    const { sheets, fixture } = await mounted();
    window.dispatchEvent(new Event('beforeprint'));
    const keys = sheets().map((sheet) =>
      sheet.querySelector('section.nv-scene')?.getAttribute('data-key'),
    );
    expect(keys).toEqual(
      fixture.componentInstance.deck.entries.map((entry) => entry.key),
    );
    expect(keys).toHaveLength(15);
    window.dispatchEvent(new Event('afterprint'));
    expect(sheets()).toHaveLength(0);
  });

  it('draws no control on a sheet', async () => {
    const { sheets } = await mounted();
    window.dispatchEvent(new Event('beforeprint'));
    expect(sheets().length).toBeGreaterThan(0);
    expect(
      document.body.querySelector(
        '.nv-print :is(button, a, input, .nv-chrome, .nv-bar--top)',
      ),
    ).toBeNull();
  });

  it('leaves the body when the stage goes', async () => {
    const { fixture } = await mounted();
    fixture.componentInstance.open.set(false);
    fixture.detectChanges();
    expect(document.body.querySelector('.nv-print')).toBeNull();
  });
});

describe('the print sheet of Neue', () => {
  const sheet = readFileSync(
    'apps/web/src/app/features/reports/neue-view/styles/print.scss',
    'utf8',
  );
  const stage = readFileSync(
    'apps/web/src/app/features/reports/neue-view/styles/stage.scss',
    'utf8',
  );

  it('draws no sheet on a screen', () => {
    expect(sheet.split('@media print')[0]).toMatch(
      /\.nv-print\s*\{\s*display:\s*none;/,
    );
  });

  it('gives each page a sheet of its own, and prints nothing else while the stage is open', () => {
    const print = sheet.slice(sheet.indexOf('@media print'));
    expect(print).toMatch(/break-after:\s*page/);
    expect(print).toMatch(
      /html\.nv-open body > :not\(\.nv-print\)\s*\{\s*display:\s*none/,
    );
    expect(print).toMatch(/print-color-adjust:\s*exact/);
  });

  it('does not print the stage itself: its bars and controls stay off the paper', () => {
    expect(stage).toMatch(
      /@media print\s*\{\s*dialog\.nv-stage\s*\{\s*display:\s*none/,
    );
  });
});
