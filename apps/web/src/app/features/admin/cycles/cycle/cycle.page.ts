import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { IconComponent, PAGE_HEADER } from '../../../../shared/ui';
import { explain } from '../cycle-messages';
import { COMMON, FRAME } from '../cycle-words';
import { CycleStore } from '../cycle.store';
import { CycleCrumbsComponent } from './cycle-locator.component';
import { CYCLES_PATH } from './cycle-sections';

/**
 * The frame of every page of one cycle. It opens the cycle the address names, and
 * shows exactly one of four things: a placeholder while the cycle loads; the routed
 * page once it is known; that the cycle could not be found; or that it could not be
 * loaded, with "Try again". A page is drawn only for a cycle the store
 * holds, so no page ever shows a form or a figure for a cycle that is not there. The
 * margin of each page is `<app-cycle-locator>`.
 */
@Component({
  selector: 'app-cycle-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterOutlet, PAGE_HEADER, CycleCrumbsComponent, IconComponent],
  template: `
    @switch (store.state().kind) {
      @case ('READY') {
        <router-outlet />
      }
      @case ('LOADING') {
        <app-page-header [loading]="true" [loadingLabel]="words.loading" icon="cycle" tone="amber">
          <app-cycle-crumbs appPageLocator />
        </app-page-header>
      }
      @case ('NOT_FOUND') {
        <app-page-header
          [heading]="words.notFound"
          [lede]="words.notFoundNext"
          icon="lost"
          tone="slate"
        >
          <app-cycle-crumbs appPageLocator />
          <p class="next">
            <a class="btn quiet" [routerLink]="cycles"><app-icon name="back" [size]="18" />{{
              words.backToCycles
            }}</a>
          </p>
        </app-page-header>
      }
      @case ('FAILED') {
        <app-page-header
          [heading]="failure().title"
          [lede]="failure().next"
          icon="server-error"
          tone="rose"
        >
          <app-cycle-crumbs appPageLocator />
          <p class="next">
            <button
              type="button"
              class="btn quiet"
              (click)="store.tryAgain()"
            >
              {{ common.tryAgain }}
            </button>
          </p>
        </app-page-header>
      }
    }
  `,
  styles: `
    .next {
      margin-top: var(--space-6);
    }
  `,
})
export class CyclePage {
  /** The identifier in the address, as the router gives it. */
  readonly cycleId = input.required<string>();

  protected readonly store = inject(CycleStore);
  protected readonly words = FRAME;
  protected readonly common = COMMON;
  protected readonly cycles = CYCLES_PATH;

  protected readonly failure = computed(() => {
    const state = this.store.state();
    const notice =
      state.kind === 'FAILED' ? explain(state.failure, this.words.failed) : null;
    // Nothing is said of a session that has ended: the dialog stands over the page.
    return notice ?? { title: this.words.failed, next: '' };
  });

  constructor() {
    effect(() => {
      const cycleId = this.cycleId();
      untracked(() => this.store.open(cycleId));
    });
  }
}
