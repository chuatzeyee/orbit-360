import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { ActiveCycleHome } from '@orbit360/contract';
import { ToastService } from '../../../shared/services/toast.service';
import { BusyDirective, FIELD, IconComponent } from '../../../shared/ui';
import { addressLine, copyText } from './copy-addresses';
import { CHASE } from './dashboard-words';

/**
 * The chase as the Instrument head carries it: the one primary button of the dashboard. Orbit 360 sends no e-mail: the button copies the addresses the server sent with
 * the count, for a message of the administrator's own. Where the browser refuses the
 * clipboard, the same addresses are shown beneath to be copied by hand, and nothing is
 * claimed. Nothing about a copy is sent or kept.
 */
@Component({
  selector: 'app-instrument-chase',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, IconComponent, BusyDirective],
  template: `
    @if (addresses().length > 0) {
      <button
        type="button"
        class="btn go"
        [appBusy]="copying()"
        (click)="copy()"
      >
        <app-icon name="mail" [size]="18" />{{ label() }}
      </button>
    }
    @if (refused()) {
      <div class="by-hand" role="alert">
        <p class="small">
          {{ words.notCopied.title }} {{ words.notCopied.next }}
        </p>
        <app-field class="dense" [label]="words.byHand">
          <!-- One line, however many addresses: selected whole, it is copied whole. -->
          <input #byHand appFieldControl readonly [value]="line()" />
        </app-field>
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-3);
    }

    :host:empty {
      display: none;
    }

    .by-hand {
      display: grid;
      gap: var(--space-2);
      max-width: var(--measure);
    }

    .by-hand .small {
      color: var(--ink-2);
    }
  `,
})
export class InstrumentChaseComponent {
  readonly view = input.required<ActiveCycleHome>();

  private readonly toasts = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly byHand = viewChild<ElementRef<HTMLInputElement>>('byHand');

  protected readonly words = CHASE;
  protected readonly copying = signal(false);
  /** The browser would not give the clipboard: the addresses are shown instead. */
  protected readonly refused = signal(false);

  /** Exactly the addresses the server sent with the count: none is added, dropped or reordered. */
  protected readonly addresses = computed(
    () => this.view().owingEmailAddresses,
  );
  protected readonly line = computed(() => addressLine(this.addresses()));
  protected readonly label = computed(() =>
    CHASE.copy(this.addresses().length),
  );

  protected async copy(): Promise<void> {
    if (this.copying()) {
      return;
    }
    this.copying.set(true);
    const copied = await copyText(this.line());
    this.copying.set(false);
    this.refused.set(!copied);
    if (copied) {
      this.toasts.confirm(CHASE.copied(this.addresses().length));
      return;
    }
    // The addresses stand selected, ready to be copied by hand.
    afterNextRender(
      () => {
        const field = this.byHand()?.nativeElement;
        field?.focus();
        field?.select();
      },
      { injector: this.injector },
    );
  }
}
