import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  type ActivatedRouteSnapshot,
  NavigationEnd,
  Router,
} from '@angular/router';
import type { UserRole } from '@orbit360/contract';
import { filter } from 'rxjs';
import { ToastService } from '../../shared/services/toast.service';
import { initials } from '../../shared/ui';
import { CHANGE_PASSWORD_PATH, SessionService } from '../auth';
import {
  currentSection,
  firstPageFor,
  isAdministrator,
  NOT_FOUND_PAGE,
  isTab,
  navigationFor,
} from './navigation';
import { REPORTS_TO_READ } from './report-availability';

/** The words for each role, as the account card shows them. */
const ROLE_NAMES: Readonly<Record<UserRole, string>> = {
  SUPER_ADMIN: 'Super administrator',
  HR_ADMIN: 'HR administrator',
  MANAGER: 'Manager',
  STAFF: 'Staff',
};

/**
 * What every part of the shell knows about the signed-in person and where they are:
 * the rail, the phone top bar and the tab bar read it, so they never disagree. While a
 * person's password is temporary no destination is offered; signing out still is. Provided by the shell, so it lives exactly as long as the shell.
 */
@Injectable()
export class ShellNav {
  private readonly session = inject(SessionService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);
  private readonly url = signal(this.router.url);
  /** On the not-found page no item is current, whatever the address begins with. */
  private readonly lost = signal(false);
  private readonly toRead = inject(REPORTS_TO_READ);

  readonly changePassword = CHANGE_PASSWORD_PATH;
  /** The signed-in person as the server gave them: the role is the only one used. */
  readonly person = this.session.person;
  readonly initials = computed(() =>
    initials(this.person()?.displayName ?? ''),
  );
  readonly roleName = computed(() => {
    const role = this.person()?.role;
    return role ? ROLE_NAMES[role] : '';
  });
  /** Held at the change-password step: every other address leads back to it. */
  readonly held = computed(() => !!this.person()?.passwordIsTemporary);
  readonly home = computed(() =>
    this.held()
      ? CHANGE_PASSWORD_PATH
      : firstPageFor(this.person()?.role ?? null),
  );
  readonly section = computed(() =>
    this.lost() ? undefined : currentSection(this.url(), this.items()),
  );
  readonly onChangePassword = computed(
    () => this.url().split(/[?#]/)[0] === CHANGE_PASSWORD_PATH,
  );

  /** On Data protection, which is an entry of the account panel and of the phone's last tab. */
  readonly onDataProtection = computed(() =>
    this.url().split(/[?#]/)[0].startsWith('/data-protection'),
  );

  /** Every destination for this person. */
  readonly items = computed(() =>
    this.held()
      ? []
      : navigationFor(this.person()?.role ?? null, this.toRead()),
  );
  readonly administrator = computed(() =>
    isAdministrator(this.person()?.role ?? null),
  );
  readonly adminItems = computed(() =>
    this.items().filter((item) => item.admin),
  );
  readonly ownItems = computed(() =>
    this.items().filter((item) => !item.admin),
  );
  /** The phone tab bar's own tabs; the rest go under More. */
  readonly tabs = computed(() =>
    this.items().filter((item) => isTab(item, this.administrator())),
  );
  readonly more = computed(() =>
    this.items().filter((item) => !isTab(item, this.administrator())),
  );

  /** Every move to another page: the menus close on it. */
  readonly moved = signal(0);

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.url.set(this.router.url);
        this.lost.set(matchedNothing(this.router.routerState.snapshot.root));
        this.moved.update((count) => count + 1);
      });
  }

  /** Ends the session on the server; the sign-in page is then loaded afresh. */
  signOut(): void {
    this.session.signOut().catch(() =>
      // The interface does not pretend: nothing was ended, and the person is told so.
      this.toasts.fail(
        'Orbit could not be reached, so you are still signed in. Try signing out again.',
      ),
    );
  }
}

/** True when the page shown is the one for an address that matched no other. */
function matchedNothing(route: ActivatedRouteSnapshot): boolean {
  let deepest = route;
  while (deepest.firstChild) {
    deepest = deepest.firstChild;
  }
  return deepest.data[NOT_FOUND_PAGE] === true;
}
