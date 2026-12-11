import { TestBed } from '@angular/core/testing';
import { deckOf } from '../deck/deck-of';
import { NEUE_REPORTS } from '../testing/neue-reports';
import { chromeView } from './chrome.model';
import { NeuePagesComponent } from './neue-pages.component';

const DECK = deckOf(NEUE_REPORTS.full);

function draw(scene = 'cover') {
  const fixture = TestBed.createComponent(NeuePagesComponent);
  fixture.componentRef.setInput(
    'view',
    chromeView(DECK, scene, {
      was: -1,
      playing: false,
      hasMore: false,
      reduced: false,
    }),
  );
  const asked: string[] = [];
  fixture.componentInstance.page.subscribe((key) => asked.push(key));
  fixture.componentInstance.print.subscribe(() => asked.push('print'));
  const root = fixture.nativeElement as HTMLElement;
  document.body.append(root);
  fixture.detectChanges();
  TestBed.tick();
  const items = () =>
    Array.from(
      root.querySelectorAll<HTMLElement>('li > button'),
    );
  const foot = () =>
    root.querySelector<HTMLElement>('.nv-pages__foot > button') as HTMLElement;
  return { root, asked, items, foot };
}

describe('NeuePagesComponent', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('lists every page of the deck by number and whole name, under its chapter', () => {
    const { root, items } = draw();

    expect(root.querySelector('nav')?.getAttribute('aria-label')).toBe(
      'Pages of the report',
    );
    expect(
      items().map((item) => item.textContent?.replace(/\s+/g, ' ').trim()),
    ).toEqual(DECK.entries.map((entry) => `${entry.index + 1}${entry.name}`));
    expect(
      Array.from(root.querySelectorAll('.nv-pages__ch'), (heading) =>
        heading.textContent?.trim(),
      ),
    ).toEqual(DECK.chapters.map(({ name }) => name).filter(Boolean));
  });

  it('marks the page on stage and gives it the focus when it opens', () => {
    const { items } = draw('section-3');
    const current = items().filter((item) => item.hasAttribute('aria-current'));

    expect(current).toHaveLength(1);
    expect(current[0].textContent).toContain('Getting things done');
    expect(document.activeElement).toBe(current[0]);
  });

  it('asks for the page of the item pressed', () => {
    const { items, asked } = draw();

    items()[8].click();

    expect(asked).toEqual(['standouts']);
  });

  it('ends with the way to paper, which asks for the report to be printed', () => {
    const { foot, asked } = draw();

    expect(foot().textContent?.trim()).toBe('Print or save as PDF');

    foot().click();

    expect(asked).toEqual(['print']);
  });

  it('moves round its list with the up and down arrows, the way to paper included', () => {
    const { items, foot } = draw();
    const press = (key: string): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
      });
      document.activeElement?.dispatchEvent(event);
      return event;
    };

    expect(press('ArrowDown').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(items()[1]);
    press('ArrowUp');
    press('ArrowUp');
    expect(document.activeElement).toBe(foot());
    press('ArrowUp');
    expect(document.activeElement).toBe(items()[14]);
    expect(press('ArrowRight').defaultPrevented).toBe(false);
  });
});
