import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { Location } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { IconComponent, IllustrationComponent } from '../../shared/ui';
import { SIGN_IN_PATH, SessionService } from '../auth';
import { currentSection, firstPageFor, pageName } from './navigation';

export const NOT_FOUND = 'Page not found';

/**
 * Shown at an address that matches no page, inside the shell, for a signed-in person
 * and for one who is not: the Orbit with the gap where the
 * page should be, what happened, what to do next, the way to the person's own first
 * page (or to sign in) and the way back. Nobody is silently shown a different page.
 * An unknown address under the administration pages, for a person whose role admits
 * them there, is this page and not the no-access page.
 */
@Component({
  selector: 'app-not-found',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, IllustrationComponent],
  template: `
    <div class="row">
      <div class="c">
        <section class="card lost" aria-labelledby="not-found-title">
          <app-illustration name="not-found" [size]="148" />
          <h1 class="title" id="not-found-title">{{ heading }}</h1>
          <p class="lede">Check the address and try again.</p>
          <p class="address">
            <app-icon name="lost" [size]="16" />
            <span class="vh">Address: </span
            ><code>{{ asked }}</code>
          </p>
          <p class="ways">
            @if (canGoBack) {
              <button type="button" class="btn secondary" (click)="back()">
                <app-icon name="back" [size]="18" />Go back
              </button>
            }
            <a class="btn go" [routerLink]="home()"
              ><app-icon [name]="signedIn() ? 'home' : 'key'" [size]="18" />{{
                goWords()
              }}</a
            >
          </p>
        </section>
      </div>
    </div>
  `,
  styles: `
    .c {
      display: grid;
      justify-items: center;
    }

    .lost {
      display: grid;
      justify-items: center;
      gap: var(--space-4);
      width: min(600px, 100%);
      padding: var(--space-8) clamp(20px, 4vw, 48px);
      text-align: center;
      box-shadow: var(--shadow-2);
    }

    .title {
      margin: var(--space-2) 0 0;
    }

    .lede {
      margin: 0;
      max-width: 48ch;
      color: var(--ink-2);
    }

    .address {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      max-width: 100%;
      margin: 0;
      padding: var(--space-2) var(--space-4);
      border-radius: var(--radius-round);
      background: var(--paper-sunk);
      color: var(--ink-2);
      font: var(--type-small);
    }

    .address app-icon {
      flex: none;
      color: var(--royal-deep);
    }

    .address code {
      overflow-wrap: anywhere;
      text-align: left;
    }

    .ways {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-3);
      margin: var(--space-2) 0 0;
    }

    /* On a phone: a smaller graphic, and the way on above the way back. */
    @media (max-width: 720px) {
      .lost {
        gap: var(--space-3);
        padding: var(--space-6) var(--space-5);
      }

      app-illustration {
        --ill: 104px !important;
      }

      .ways {
        flex-direction: column-reverse;
        justify-self: stretch;
      }

      .ways .btn {
        width: 100%;
        min-height: 44px;
      }
    }
  `,
})
export class NotFoundPage {
  private readonly session = inject(SessionService);
  private readonly location = inject(Location);

  protected readonly heading = NOT_FOUND;
  /** The address as it was asked for, so the person can see what was mistyped. */
  protected readonly asked = addressAsked(inject(Router));
  /** Only when there is somewhere in this tab to go back to. */
  protected readonly canGoBack =
    typeof history !== 'undefined' && history.length > 1;

  protected readonly signedIn = computed(() => !!this.session.person());

  protected readonly home = computed(() => {
    const person = this.session.person();
    return person ? firstPageFor(person.role) : SIGN_IN_PATH;
  });
  protected readonly goWords = computed(() =>
    this.signedIn()
      ? `Go to ${pageName(currentSection(this.home())?.label)}`
      : 'Sign in',
  );

  protected back(): void {
    this.location.back();
  }
}

/** The address being shown: while the page is drawn, the navigation to it is still current. */
function addressAsked(router: Router): string {
  const going = router.currentNavigation();
  return going
    ? router.serializeUrl(going.finalUrl ?? going.extractedUrl)
    : router.url;
}
