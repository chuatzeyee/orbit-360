// The strip of the chrome: story segments, a tick for each of the deck's pages, grouped
// under the name of their chapter. A tick goes to its page and a chapter's name to the
// chapter's first; a tick under the pointer or the focus says its page. It draws one
// state and emits what the reader asks.
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import type { NeueDeck, NeuePageKey } from '../deck/deck.types';
import { NEUE_WORDS } from '../neue.words';
import type { ChromeView } from './chrome.model';

/** How far the wave of the ticks counts: a tick further from the page left waits no longer. */
const WAVE_MOST = 24;

/**
 * The chapters of a deck, each with its name and a tick for every page it holds. A chapter of one page with no
 * name (the closing page) takes its page's; a run of pages with no chapter set has no name at all, so that a design
 * without chapters is not labelled by its first page throughout.
 */
function chaptersOf({ entries, chapters }: NeueDeck) {
  return chapters.map(({ name, start, end }, chapter) => {
    const first = entries[start];
    const named = name || (end - start === 1 ? first.name : '');
    return {
      chapter,
      pages: end - start,
      first: first.key,
      name: named,
      label: named === '' ? '' : NEUE_WORDS.chapterPages(named),
      ticks: entries.slice(start, end).map(({ key, index, name: page }) => ({
        key,
        index,
        name: page,
        label: NEUE_WORDS.tick(index + 1, page),
      })),
    };
  });
}

@Component({
  selector: 'app-neue-strip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  templateUrl: './neue-strip.component.html',
  styleUrl: './neue-strip.component.scss',
  host: {
    class: 'nv-strip',
    role: 'group',
    '[attr.aria-label]': 'label()',
    '(pointerover)': 'over($event)',
    '(focusin)': 'over($event)',
    '(pointerleave)': 'peek.emit("")',
    '(focusout)': 'peek.emit("")',
  },
})
export class NeueStripComponent {
  readonly view = input.required<ChromeView>();
  /** The page the reader asks for: a tick's own, or the first of a chapter. */
  readonly page = output<NeuePageKey>();
  /** The page of the tick under the pointer or the focus, in words; empty once it is left. */
  readonly peek = output<string>();

  /** The deck, read apart from the rest of the state so that the chapters are built once a deck. */
  private readonly deck = computed(() => this.view().deck);
  protected readonly chapters = computed(() => chaptersOf(this.deck()));
  protected readonly label = computed(() => NEUE_WORDS.strip(this.view().of));

  /** The page on stage: the tick that says where the reader is, and the strip's one tab stop. */
  protected readonly current = computed(() => this.view().now);

  constructor() {
    const strip = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    // A page turned by a key under a focused tick: the focus goes with the page.
    afterRenderEffect(() => {
      const now = this.current();
      const held = document.activeElement;
      if (held?.classList.contains('nv-tick') && strip.contains(held)) {
        strip
          .querySelector<HTMLElement>(`.nv-tick[data-i="${now}"]`)
          ?.focus({ preventScroll: true });
      }
    });
  }

  /** How long a tick waits in the wave, in quarter steps: its distance from the page left. */
  protected wave(index: number, was: number): number {
    return Math.min(Math.abs(index - was), WAVE_MOST);
  }

  protected over(event: Event): void {
    const tick =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>('button.nv-tick')
        : null;
    const entry = tick
      ? this.deck().entries[Number(tick.dataset['i'])]
      : undefined;
    if (entry) {
      this.peek.emit(NEUE_WORDS.peek(entry.index + 1, entry.name));
    }
  }
}
