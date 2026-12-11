import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommentCheckContext } from '../../features/survey/form/question/comment-check-context';
import { PendingNoticesComponent } from '../../features/data-protection/pending-notices.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
  RouterOutlet,
} from '@angular/router';
import { filter } from 'rxjs';
import { ToastContainerComponent } from '../../shared/components/toast-container/toast-container.component';
import { FooterComponent } from './footer.component';
import { PageBleed } from './page-bleed';
import { RailComponent } from './rail.component';
import { ShellNav } from './shell-nav';
import { TabBarComponent } from './tab-bar.component';
import { TopBarComponent } from './top-bar.component';

/** The route data key that puts a page in focus mode: no rail, no bars, no tab bar. */
export const FOCUS_MODE = 'focus';
/** The route data key of a page that takes the whole window: the footer under it is taken out of reach. */
export const WHOLE_WINDOW = 'wholeWindow';

/**
 * The one frame round every page: the skip link,
 * the rail (900 pixels and wider) or the phone's top bar and tab bar,
 * the page's main content, the footer line and the toast outlet. A page that runs edge
 * to edge (PageBleed) has the signed-out bar laid over its top and no measure of its own. A route whose data sets
 * `focus: true` (answering a form) is shown without the rail and the bars.
 *
 * The main region is the page container (.wrap.page), so a routed page is a sequence of
 * .row and never restates the container. After a move to another page, focus is put at
 * the start of the main content; the router shows the page from its top.
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterOutlet,
    RailComponent,
    TopBarComponent,
    TabBarComponent,
    FooterComponent,
    ToastContainerComponent,
    PendingNoticesComponent,
  ],
  providers: [ShellNav],
  template: `
    <a class="skip" href="#main" (click)="skipToMain($event)"
      >Skip to main content</a
    >
    <div
      class="app"
      [class.with-rail]="framed()"
      [class.focus]="focus()"
      [class.whole]="whole()"
      [class.bleed]="bleed()"
    >
      @if (framed()) {
        <app-rail />
      }
      <div class="col">
        @if (!focus()) {
          <app-top-bar [attr.data-theme]="bleed() ? 'dark' : null" />
        }
        <main #main id="main" class="wrap page" tabindex="-1">
          <router-outlet />
        </main>
        <div class="foot-band" [attr.inert]="whole() ? '' : null">
          <app-footer class="wrap" />
        </div>
      </div>
    </div>
    @if (framed()) {
      <app-tab-bar />
    }
    <app-toast-container />
    <!-- A reviewee is told of a cycle when they next open Orbit. Fetched apart from the first load. -->
    @if (signedIn()) {
      @defer (on immediate) {
        <app-pending-notices />
      }
    }
  `,
  styleUrl: './shell.component.scss',
})
export class ShellComponent {
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly nav = inject(ShellNav);
  private readonly router = inject(Router);
  private readonly pageBleed = inject(PageBleed);

  /** True on a page in focus mode. */
  protected readonly focus = signal(false);
  /** True on a page that takes the whole window, over the footer. */
  protected readonly whole = signal(false);
  /**
   * True under a page that runs edge to edge (the front door). Its top is a dark field in
   * either theme, so the bar that lies over it takes the dark values of every token.
   */
  protected readonly bleed = computed(
    () => this.pageBleed.on() && !this.nav.person(),
  );
  /** Somebody is signed in to an organisation. */
  protected readonly signedIn = computed(() => !!this.nav.person());
  /** The rail and the tab bar: for a signed-in person, outside focus mode. */
  protected readonly framed = computed(
    () => !!this.nav.person() && !this.focus(),
  );

  constructor() {
    // The comment check may know the writer's own name, to say when it is in a comment.
    const check = inject(CommentCheckContext);
    effect(() => check.reviewerName.set(this.nav.person()?.displayName ?? ''));
    // The path of the page now shown; nothing until the first page has been shown, so
    // that on arrival focus stays at the top and the first Tab reaches the skip link.
    let shown: string | null = null;
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const root = this.router.routerState.snapshot.root;
        this.focus.set(asksFor(root, FOCUS_MODE));
        this.whole.set(asksFor(root, WHOLE_WINDOW));
        const path = event.urlAfterRedirects.split(/[?#]/)[0];
        if (shown !== null && path !== shown) {
          this.main().nativeElement.focus({ preventScroll: true });
        }
        shown = path;
      });
  }

  /** With base href="/", following "#main" would load the root address, so focus is moved here. */
  protected skipToMain(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}

/** True when any route on the way to the page shown asks for a mode by its key. */
function asksFor(route: ActivatedRouteSnapshot | null, key: string): boolean {
  for (let at = route; at; at = at.firstChild) {
    if (at.data[key] === true) {
      return true;
    }
  }
  return false;
}
