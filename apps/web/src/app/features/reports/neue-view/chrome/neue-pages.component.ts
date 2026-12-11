// The Pages menu of the chrome: the pages of the deck by number and name, under the
// names of their chapters, with the page on stage marked. It hangs from its control,
// takes the focus when it opens, and moves with the up and down arrows round its list.
// At its foot stands the way to paper. The stage opens and closes it; it only asks for
// a page, or for the report to be printed.
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import type { NeuePageKey } from '../deck/deck.types';
import { NEUE_WORDS } from '../neue.words';
import type { ChromeView } from './chrome.model';

@Component({
  selector: 'app-neue-pages',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './neue-pages.component.html',
  styleUrl: './neue-pages.component.scss',
  host: { '(keydown)': 'key($event)' },
})
export class NeuePagesComponent {
  /** The state of the chrome: its deck is listed, and the page on stage is marked. */
  readonly view = input.required<ChromeView>();
  readonly page = output<NeuePageKey>();
  /** The whole report on paper, a sheet a page, was asked for. */
  readonly print = output();

  protected readonly words = NEUE_WORDS;

  /** The chapters of the deck, each with its pages by number and whole name. */
  protected readonly chapters = computed(() => {
    const { entries, chapters } = this.view().deck;
    return chapters.map(({ name, start, end }, at) => ({
      at,
      name,
      items: entries.slice(start, end).map((entry) => ({
        key: entry.key,
        name: entry.name,
        page: entry.index + 1,
      })),
    }));
  });

  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    afterNextRender(() => {
      const menu = this.host.querySelector<HTMLElement>('.nv-pages');
      const wrap = menu?.querySelector('.nv-wrap');
      const control = this.host
        .closest('.nv-chrome')
        ?.querySelector('[data-act="pages"]');
      if (menu && wrap && control) {
        // The menu hangs from its own control: right edges together.
        const apart =
          wrap.getBoundingClientRect().right -
          control.getBoundingClientRect().right;
        menu.style.setProperty('--nv-menu-r', `${Math.max(0, apart)}px`);
      }
      (
        menu?.querySelector<HTMLElement>('[aria-current]') ??
        menu?.querySelector('button')
      )?.focus();
    });
  }

  protected key(event: KeyboardEvent): void {
    const step =
      event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) {
      return;
    }
    const items = Array.from(
      this.host.querySelectorAll<HTMLElement>('.nv-pages__panel button'),
    );
    const at = items.findIndex((item) => item === document.activeElement);
    event.preventDefault();
    items[(at + step + items.length) % items.length]?.focus();
  }
}
