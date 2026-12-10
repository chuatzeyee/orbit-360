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
import { RouterLink } from '@angular/router';
import type { ActiveCycleHome } from '@orbit360/contract';
import { ToastService } from '../../../shared/services/toast.service';
import {
  BusyDirective,
  FIELD,
  IconComponent,
  type IconName,
  uniqueName,
} from '../../../shared/ui';
import { addressLine, copyText } from './copy-addresses';
import { CHASE } from './dashboard-words';
import { type NextAction, actionIcon } from './next-actions';

/**
 * How many people still owe feedback, and what the administrator can do about it now: the hero's actions. Orbit 360 sends no e-mail:
 * the one go button copies the addresses the server sent with the count, for a message
 * of the administrator's own. Nothing about a copy is sent or kept. Where the browser
 * refuses the clipboard, the same addresses are shown to be copied by hand, and nothing
 * is claimed. What is projected (the way to the cycle) follows the go button; the next
 * actions follow as quieter buttons.
 */
@Component({
  selector: 'app-chase',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FIELD, IconComponent, BusyDirective],
  host: { role: 'complementary', '[attr.aria-labelledby]': 'headingId' },
  template: `
    <h2 class="chase-t" [id]="headingId">
      <span class="tile sm" [class.t-coral]="owing()" [class.t-emerald]="!owing()"
        ><app-icon [name]="owing() ? 'mail' : 'submitted'" [size]="16"
      /></span>
      {{ heading() }}
    </h2>
    <div class="acts">
      @if (addresses().length > 0) {
        <button
          type="button"
          class="btn go lg"
          [appBusy]="copying()"
          (click)="copy()"
        >
          <app-icon name="copy" [size]="18" />{{ copyLabel() }}
        </button>
      }
      <ng-content />
      @if (actions().length > 0) {
        <span class="next">
          @for (action of actions(); track action.label) {
            <a
              class="btn ghost lg"
              [routerLink]="action.link"
              [queryParams]="action.query"
              ><app-icon [name]="iconOf(action)" [size]="18" />{{
                action.label
              }}</a
            >
          }
        </span>
      }
    </div>
    @if (refused()) {
      <div class="alert" role="alert">
        <app-icon name="warning" />
        <div>
          <p class="alert-title">{{ words.notCopied.title }}</p>
          <p>{{ words.notCopied.next }}</p>
        </div>
      </div>
      <app-field class="dense" [label]="words.byHand">
        <!-- One line, however many addresses: selected whole, it is copied whole. -->
        <input #byHand appFieldControl readonly [value]="line()" />
      </app-field>
    }
    @if (view().deactivatedOutstandingCount > 0) {
      <p class="note warn">
        <app-icon name="person-off" [size]="16" />{{ deactivated() }}
      </p>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
      margin-top: var(--space-2);
    }

    .chase-t {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      font: var(--type-item);
      color: var(--ink);
    }

    .acts,
    .next {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }

    .note {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      max-width: 72ch;
      font: var(--type-small);
      color: var(--ink-3);
    }

    .note app-icon {
      flex: none;
      margin-top: 1px;
    }

    .note.warn {
      color: var(--ink-2);
    }

    .note.warn app-icon {
      color: var(--amber-deep);
    }

    .alert,
    .field {
      max-width: var(--measure);
    }

    @media (max-width: 640px) {
      .acts > .btn,
      .next,
      .next .btn {
        flex: 1 1 100%;
      }
    }
  `,
})
export class ChaseComponent {
  readonly view = input.required<ActiveCycleHome>();
  /** The next actions of the home, already narrowed to the pages that are built. */
  readonly actions = input.required<readonly NextAction[]>();

  private readonly toasts = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly byHand = viewChild<ElementRef<HTMLInputElement>>('byHand');

  protected readonly words = CHASE;
  protected readonly headingId = uniqueName('chase');
  protected readonly copying = signal(false);
  /** The browser would not give the clipboard: the addresses are shown instead. */
  protected readonly refused = signal(false);

  /** Exactly the addresses the server sent with the count: none is added, dropped or reordered. */
  protected readonly addresses = computed(
    () => this.view().owingEmailAddresses,
  );
  protected readonly owing = computed(() => this.view().owingCount > 0);
  protected readonly line = computed(() => addressLine(this.addresses()));
  protected readonly heading = computed(() => {
    const { owingCount, deactivatedOutstandingCount } = this.view();
    if (owingCount > 0) {
      return CHASE.heading(owingCount);
    }
    return deactivatedOutstandingCount > 0
      ? CHASE.nobodyWhoCanSignIn
      : CHASE.nobody;
  });
  protected readonly copyLabel = computed(() =>
    CHASE.copy(this.addresses().length),
  );
  protected readonly deactivated = computed(() =>
    CHASE.deactivated(this.view().deactivatedOutstandingCount),
  );

  protected iconOf(action: NextAction): IconName {
    return actionIcon(action);
  }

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
