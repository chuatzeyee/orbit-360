// Test support. The takeover's seat on the stage, with nothing drawn and nothing
// played: it records what the stage asks of it and resolves at once, with nothing to
// move from, unless a spec tells it otherwise. Its host carries an attribute of its own
// so that Angular gives it another component ID than the takeover it stands in for,
// whose selector and shape it shares. Nothing in the application imports it.
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { RateeReportDetail } from '@orbit360/contract';
import type { NeueDeck } from '../deck/deck.types';
import type { MoveExtras, Takeover } from '../engine/engine.contract';

type Opened = Awaited<ReturnType<Takeover['open']>>;

export interface TakeoverAsked {
  readonly did: 'open' | 'close' | 'settle';
  readonly origin: DOMRect | null;
}

@Component({
  selector: 'app-neue-takeover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-stand-in': '' },
  template: '',
})
export class TakeoverStandIn implements Takeover {
  readonly report = input<RateeReportDetail | null>(null);
  readonly deck = input<NeueDeck | null>(null);

  /** What the stage asked, in order. */
  readonly asked: TakeoverAsked[] = [];

  /** What open resolves with; a spec may hand in its own, held open for as long as it likes. */
  opens: (ready?: Promise<void>) => Promise<Opened> = () =>
    Promise.resolve({
      from: null as HTMLElement | null,
      extras: null as MoveExtras | null,
    });

  /** What close waits for. */
  closes: () => Promise<void> = () => Promise.resolve();

  open(origin: DOMRect | null, ready?: Promise<void>): Promise<Opened> {
    this.asked.push({ did: 'open', origin });
    return this.opens(ready);
  }

  close(origin: DOMRect | null): Promise<void> {
    this.asked.push({ did: 'close', origin });
    return this.closes();
  }

  settle(): void {
    this.asked.push({ did: 'settle', origin: null });
  }
}
