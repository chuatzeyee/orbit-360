// Neue on paper: every page of the deck in order, a page a sheet, drawn at rest with no
// control on it. The scenes are loaded while the stage is open and mounted only for the
// length of a print, so the stage itself never holds more than the scenes that move.
// The sheets stand directly under the document's body, where the print sheet hides
// everything else: the web report under the stage is not printed while Neue is open.
import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import type { NeueDeck } from '../deck/deck.types';
import type { LoadedScene, SceneStore } from '../scene/scene-store';

@Component({
  selector: 'app-neue-print',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NgComponentOutlet],
  styleUrl: '../styles/print.scss',
  host: {
    class: 'nv-stage nv-print',
    'aria-hidden': 'true',
    // Nothing on a sheet is a control: a row that opens a page on the stage is only drawn here.
    inert: '',
    '(window:beforeprint)': 'fill()',
    '(window:afterprint)': 'clear()',
  },
  template: `
    @for (sheet of sheets(); track sheet.entry.key) {
      <div class="nv-sheet">
        <ng-container
          *ngComponentOutlet="
            sheet.module.SCENE;
            inputs: { source: sheet.source, entry: sheet.entry, arrive: null }
          "
        />
      </div>
    }
  `,
})
export class NeuePrintComponent {
  /** The deck of the report in hand: a sheet a page of it. */
  readonly deck = input.required<NeueDeck>();
  /** The stage's own store, so a scene's module is fetched once for the stage and for paper. */
  readonly store = input.required<SceneStore>();

  /** Every page of the deck that has loaded, in the order of the deck. */
  private readonly ready = signal<readonly LoadedScene[]>([]);
  private readonly printing = signal(false);
  protected readonly sheets = computed(() =>
    this.printing() ? this.ready() : [],
  );

  private readonly changes = inject(ChangeDetectorRef);
  private turn = 0;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const view = inject(DOCUMENT);
    // Moved once it stands in the stage: created, it has no place yet, and the stage would put it back.
    afterNextRender(() => view.body.appendChild(host));
    // A print asked for by a script, or shown as a preview, changes the medium without the two events.
    const medium = view.defaultView?.matchMedia?.('print');
    const heard = (event: MediaQueryListEvent): void =>
      event.matches ? this.fill() : this.clear();
    medium?.addEventListener?.('change', heard);
    inject(DestroyRef).onDestroy(() => {
      this.turn += 1;
      medium?.removeEventListener?.('change', heard);
      host.remove();
    });
    effect(() => void this.load(this.deck(), this.store()));
  }

  /** The print begins: the sheets are drawn at once, before the browser lays the paper out. */
  protected fill(): void {
    if (!this.printing()) {
      this.printing.set(true);
      this.changes.detectChanges();
    }
  }

  protected clear(): void {
    if (this.printing()) {
      this.printing.set(false);
      this.changes.detectChanges();
    }
  }

  /** Loads the scene of every page; a page whose module did not load has no sheet. */
  private async load(deck: NeueDeck, store: SceneStore): Promise<void> {
    const turn = (this.turn += 1);
    const loaded = await Promise.all(
      deck.entries.map((entry) => store.load(entry.key)),
    );
    if (turn === this.turn) {
      this.ready.set(loaded.filter((scene) => scene.source !== null));
    }
  }
}
