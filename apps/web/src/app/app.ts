import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import {
  COULD_NOT_CHECK,
  SessionEndedDialogComponent,
  SessionService,
} from './core/auth';
import { ShellNav } from './core/layout/shell-nav';
import { TopBarComponent } from './core/layout/top-bar.component';
import { IconSpriteComponent, SkeletonComponent } from './shared/ui';

/**
 * The root. Until the server has said who is signed in, the router holds every page
 * and the root shows the bar with nobody in it and a placeholder. When that cannot be found out it says so and offers to try again; it
 * shows no person, no navigation and no page, and treats nobody as signed in. The signed-out dialog is mounted once, here, over every page.
 */
@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    IconSpriteComponent,
    TopBarComponent,
    SkeletonComponent,
    SessionEndedDialogComponent,
  ],
  // The signed-out bar reads the shell's state, as it does inside the shell.
  providers: [ShellNav],
  host: { '(window:pageshow)': 'shownAgain($event)' },
  template: `
    <!-- The icon sprite is mounted once, here, so that every page has it. -->
    <app-icon-sprite />
    @if (notKnown(); as state) {
      <app-top-bar />
      <main class="wrap page">
        <div class="row">
          <div class="m"></div>
          <div class="c">
            @if (state === 'UNKNOWN') {
              <app-skeleton
                class="skeleton-headline"
                label="Checking your sign-in"
                [lines]="2"
              />
            } @else {
              <div role="alert">
                <h1 class="headline">{{ couldNotCheck }}</h1>
                <p class="lede">Orbit 360 could not be reached. Try again.</p>
              </div>
              <p class="again">
                <button
                  type="button"
                  class="btn primary"
                  (click)="session.tryAgain()"
                >
                  Try again
                </button>
              </p>
            }
          </div>
        </div>
      </main>
    }
    <router-outlet />
    <app-session-ended-dialog />
  `,
  styles: '.again { margin-top: var(--space-6); }',
})
export class App {
  protected readonly session = inject(SessionService);
  protected readonly couldNotCheck = COULD_NOT_CHECK;

  constructor() {
    void this.session.establish();
  }

  /** The state to draw here, or null once the router has a page to show. */
  protected notKnown(): 'UNKNOWN' | 'UNAVAILABLE' | null {
    const { kind } = this.session.state();
    return kind === 'UNKNOWN' || kind === 'UNAVAILABLE' ? kind : null;
  }

  /**
   * A page restored from the back-forward cache was not loaded, so nothing has asked
   * who is signed in: after a sign-out it must not be shown as it was.
   */
  protected shownAgain(event: PageTransitionEvent): void {
    if (event.persisted) {
      void this.session.refresh();
    }
  }
}
