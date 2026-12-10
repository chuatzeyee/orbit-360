// The chrome of the stage: the strip of the story; the position; Play, Pages and Close;
// the ways back and forward, named by where they lead, with the template's copyright
// line between them; and the sign that more of a page lies below. It draws one state
// and emits what the reader asks: the stage decides what happens.
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewEncapsulation,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { IconComponent } from '../../../../shared/ui';
import { NEUE_WORDS } from '../neue.words';
import type { ChromeAct, ChromeView } from './chrome.model';
import { NeuePagesComponent } from './neue-pages.component';
import { NeueStripComponent } from './neue-strip.component';

@Component({
  selector: 'app-neue-chrome',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [IconComponent, NeuePagesComponent, NeueStripComponent],
  templateUrl: './neue-chrome.component.html',
  styleUrl: './neue-chrome.component.scss',
  host: {
    '[attr.data-field]': 'view().field',
    '[style]': 'view().vars',
    '[class.nv-has-more]': 'view().hasMore',
  },
})
export class NeueChromeComponent {
  readonly view = input.required<ChromeView>();
  /** The copyright line of the report's template; none where it has none. */
  readonly copyright = input<string | null>(null);
  /** What the chrome that was said where the chapter's name stands: the ghost goes on saying it. */
  readonly peek = input('');
  /** Whether the Pages menu is open: the stage holds that, since Escape and a press elsewhere close it. */
  readonly pagesOpen = input(false);
  readonly act = output<ChromeAct>();

  protected readonly words = NEUE_WORDS;

  /** The page of the tick under the pointer or the focus; a new state of the chrome clears it. */
  protected readonly peeked = linkedSignal({
    source: this.view,
    computation: () => '',
  });

  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** The position in words, with the number of the page set apart inside them. */
  protected readonly position = computed(() => {
    const { page, of } = this.view();
    const words = NEUE_WORDS.pageOf(page, of);
    const number = String(page);
    const at = words.indexOf(number);
    return at < 0
      ? { before: words, number: '', after: '' }
      : {
          before: words.slice(0, at),
          number,
          after: words.slice(at + number.length),
        };
  });

  /** What the forward control is called: its destination, or where Restart leads. */
  protected readonly forwardName = computed(() => {
    const { forward, deck } = this.view();
    return forward.restart
      ? NEUE_WORDS.restartTo(deck.entries[0].name)
      : NEUE_WORDS.onTo(forward.label);
  });

  /** Passes on what the reader asks. A chrome drawn inert, the ghost of a move, asks nothing. */
  protected ask(act: ChromeAct): void {
    if (!this.host.hasAttribute('inert')) {
      this.act.emit(act);
    }
  }
}
