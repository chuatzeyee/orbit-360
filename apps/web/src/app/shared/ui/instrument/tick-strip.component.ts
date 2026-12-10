import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { TICK_COLOUR, TickTone } from './tick-tone';

/**
 * The most ticks a strip draws. Above this a strip of one tick per form would run off
 * its row (a 3-pixel tick and a 2-pixel gap make 60 ticks 300 pixels wide), so larger
 * counts are scaled down to 60 ticks in proportion; the label keeps the true figures.
 */
export const MOST_TICKS = 60;

/** What each tick of the strip shows. */
type TickState = 'on' | 'saved' | 'off';

/**
 * A tick strip: one tick per form in a row, the ones in
 * taller and coloured in the tone, the ones saved but not submitted taller and amber,
 * the rest short in sunk paper. It is an image named "<on> of <n>" unless given a name.
 */
@Component({
  selector: 'app-tick-strip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'ticks',
    role: 'img',
    '[class.tall]': 'tall()',
    '[attr.aria-label]': 'name()',
    '[style.--tick]': 'colour()',
  },
  template: `
    @for (state of states(); track $index) {
      <i [class.on]="state === 'on'" [class.saved]="state === 'saved'"></i>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: flex-end;
      gap: 2px;
      height: 12px;
    }

    i {
      display: block;
      width: 3px;
      height: 8px;
      border-radius: 1px;
      background: var(--paper-sunk-2);
    }

    i.on {
      height: 12px;
      background: var(--tick);
    }

    i.saved {
      height: 12px;
      background: var(--amber);
    }

    :host(.tall) {
      height: 18px;
      gap: var(--space-1);
    }

    :host(.tall) i {
      width: 4px;
      height: 11px;
    }

    :host(.tall) i.on,
    :host(.tall) i.saved {
      height: 18px;
    }
  `,
})
export class TickStripComponent {
  /** How many forms there are, how many are in, and how many are saved but not yet in. */
  readonly n = input.required<number>();
  readonly on = input.required<number>();
  readonly saved = input(0);
  readonly tone = input<TickTone>('accent');
  /** The taller strip of a list row. */
  readonly tall = input(false);
  /** The accessible name; "<on> of <n>" unless given. */
  readonly label = input('');
  /** The most ticks to draw: fewer where the strip must sit beside words on one line. */
  readonly most = input(MOST_TICKS);

  protected readonly name = computed(
    () => this.label() || `${this.on()} of ${this.n()}`,
  );
  protected readonly colour = computed(() => TICK_COLOUR[this.tone()]);

  protected readonly states = computed<readonly TickState[]>(() => {
    const n = Math.max(0, Math.floor(this.n()));
    const most = Math.max(1, Math.min(MOST_TICKS, Math.floor(this.most())));
    const scale = n > most ? most / n : 1;
    const shown = Math.round(n * scale);
    const on = Math.round(Math.min(n, Math.max(0, this.on())) * scale);
    const saved = Math.round(
      Math.min(n - on / scale, Math.max(0, this.saved())) * scale,
    );
    return Array.from({ length: shown }, (_, i) =>
      i < on ? 'on' : i < on + saved ? 'saved' : 'off',
    );
  });
}
