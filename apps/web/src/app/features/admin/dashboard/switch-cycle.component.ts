import {
  ChangeDetectionStrategy,
  DestroyRef,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdminHome, CycleStatus } from '@orbit360/contract';
import {
  IconComponent,
  StatusComponent,
  type StatusKind,
  uniqueName,
} from '../../../shared/ui';
import { CYCLE_STATUS_WORD } from '../users/stand-ins';
import { SWITCH_CYCLE } from './dashboard-words';
import { statusLine } from './headline';
import { allCycles } from './next-actions';

/** The pill of each state a cycle in the list can be in. */
export const CYCLE_KIND: Readonly<Record<CycleStatus, StatusKind>> = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  CLOSED: 'closed',
  ARCHIVED: 'archived',
};

/**
 * What the home belongs to, at the top of the hero: the cycle in view with its state as
 * a pill, and the control for switching to another. Each choice
 * is a link whose address names the cycle, so the choice survives a reload and can be
 * kept as a bookmark. The control is drawn only where there is another cycle to switch
 * to; its list closes on Escape and on a choice. How many cycles are in each state
 * is said by the Cycles card.
 */
@Component({
  selector: 'app-switch-cycle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, StatusComponent],
  host: { '(keydown.escape)': 'close()' },
  template: `
    @if (home().view; as view) {
      <app-status class="state-line" [kind]="kind()">{{ state() }}</app-status>
      <p class="side">{{ view.cycle.name }}</p>
    }
    @if (canSwitch()) {
      <div class="cycle-switch">
        <button
          #control
          type="button"
          class="btn ghost sm"
          [attr.aria-expanded]="open()"
          [attr.aria-controls]="listId"
          (click)="open.set(!open())"
        >
          {{ words.control
          }}<app-icon name="chevron-down" [size]="16" class="chev" />
        </button>
        <ul class="choices" [id]="listId" [hidden]="!open()">
          @for (choice of home().cycleChoices; track choice.id) {
            <li>
              @if (choice.id === home().view?.cycle?.id) {
                <span class="chosen" aria-current="true"
                  >{{ choice.name }}
                  <span class="vh">({{ words.shown }})</span></span
                >
              } @else {
                <a
                  class="choice"
                  routerLink="/admin"
                  [queryParams]="{ cycle: choice.id }"
                  (click)="open.set(false)"
                  >{{ choice.name }}</a
                >
              }
              <app-status [kind]="kinds[choice.status]">{{
                statusOf[choice.status].word
              }}</app-status>
            </li>
          }
          @if (more(); as action) {
            <li class="more">
              <a class="link" [routerLink]="action.link"
                >{{ action.label }}<app-icon name="next" [size]="14"
              /></a>
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
    }

    .side {
      min-width: 0;
      font: 620 0.9375rem/1.3 var(--font-body);
      color: var(--ink);
    }

    .cycle-switch {
      position: relative;
      flex: none;
    }

    .cycle-switch > .btn {
      white-space: nowrap;
    }

    /* A full target for a finger; on a phone, where the control usually starts a line
       of its own, its words line up with the cycle's name above. */
    @media (pointer: coarse) {
      .cycle-switch > .btn {
        min-height: var(--control-h);
      }
    }

    @media (max-width: 640px) {
      .cycle-switch {
        margin-left: calc(var(--space-3) * -1);
      }
    }

    .btn .chev {
      transition: transform var(--motion-open) var(--ease);
    }

    .btn[aria-expanded='true'] .chev {
      transform: rotate(180deg);
    }

    .choices {
      position: absolute;
      z-index: var(--z-menu);
      top: calc(100% + 6px);
      left: 0;
      width: min(380px, calc(100vw - 48px));
      max-height: 360px;
      overflow-y: auto;
      padding: var(--space-2);
      background: var(--paper-raised);
      border: var(--border-hair);
      border-radius: var(--radius-float);
      box-shadow: var(--shadow-3);
    }

    .choices li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      padding: 2px var(--space-2) 2px 0;
      border-radius: var(--radius-sm);
    }

    .choices li:hover {
      background: var(--paper-sunk);
    }

    .chosen,
    .choice {
      display: flex;
      align-items: center;
      flex: 1;
      min-width: 0;
      min-height: var(--control-h);
      padding-left: var(--space-3);
      font: var(--type-label);
      color: var(--ink);
      text-decoration: none;
    }

    .chosen {
      color: var(--royal-deep);
    }

    .choices .more {
      margin-top: var(--space-1);
      padding: var(--space-2) var(--space-3) var(--space-1);
      border-top: var(--border-hair);
      border-radius: 0;
    }

    .choices .more:hover {
      background: none;
    }
  `,
})
export class SwitchCycleComponent {
  readonly home = input.required<AdminHome>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly control = viewChild<ElementRef<HTMLButtonElement>>('control');

  protected readonly words = SWITCH_CYCLE;
  protected readonly statusOf = CYCLE_STATUS_WORD;
  protected readonly kinds = CYCLE_KIND;
  protected readonly listId = uniqueName('cycle-choices');
  protected readonly open = signal(false);

  protected readonly kind = computed(
    () => CYCLE_KIND[this.home().view?.status ?? 'DRAFT'],
  );
  /** The state in words; for an active cycle, also where it stands in its days. */
  protected readonly state = computed(() => {
    const view = this.home().view;
    return view?.status === 'ACTIVE'
      ? statusLine(view)
      : CYCLE_STATUS_WORD[view?.status ?? 'DRAFT'].word;
  });
  protected readonly more = computed(() => allCycles(this.home()));
  /** There is something to switch to: another cycle in the list, or the way to the cycles list. */
  protected readonly canSwitch = computed(() => {
    const { cycleChoices, view } = this.home();
    return (
      cycleChoices.some(({ id }) => id !== view?.cycle.id) ||
      this.more() !== null
    );
  });

  constructor() {
    // A press anywhere else closes the list.
    const outside = (event: Event): void => {
      if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
        this.open.set(false);
      }
    };
    document.addEventListener('pointerdown', outside);
    inject(DestroyRef).onDestroy(() =>
      document.removeEventListener('pointerdown', outside),
    );
  }

  protected close(): void {
    if (this.open()) {
      this.open.set(false);
      this.control()?.nativeElement.focus();
    }
  }
}
