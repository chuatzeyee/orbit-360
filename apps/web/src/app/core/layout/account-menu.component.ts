import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/ui';
import { OnboardingService } from '../onboarding/onboarding.service';
import { workspaceHere } from '../platform/workspace.store';
import { HERE } from '../tenant/here';
import { ThemeService } from '../theme/theme.service';
import type { Destination } from './navigation';
import { ShellNav } from './shell-nav';

/**
 * The entries of an account panel: who is signed in, any destinations given to it (the
 * phone's More), Match my device where the theme control offers no Device (the phone),
 * and Sign out. The panel itself, its button and where it opens belong
 * to the part of the shell that shows it.
 */
@Component({
  selector: 'app-account-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  host: { class: 'account-menu' },
  template: `
    @if (nav.person(); as person) {
      <p class="who">
        <b>{{ person.displayName }}</b>
        @if (person.jobTitle) {
          <span>{{ person.jobTitle }}</span>
        }
      </p>
      @if (setUp()) {
        <div class="entries">
          <a
            class="entry"
            routerLink="/admin/setup"
            data-testid="menu-setup"
            (click)="chosen.emit()"
          >
            <app-icon name="flag" [size]="18" />Set up
          </a>
        </div>
        <hr />
      }
      @if (destinations().length > 0) {
        <nav class="entries" aria-label="More">
          @for (item of destinations(); track item.path) {
            <a
              class="entry"
              [routerLink]="item.path"
              [attr.aria-current]="item === nav.section() ? 'page' : null"
              (click)="chosen.emit()"
            >
              <app-icon [name]="item.icon" [size]="18" />{{ item.label }}
            </a>
          }
        </nav>
        <hr />
      }
      @if (workspace; as workspace) {
      <nav class="entries" aria-label="Organisation">
        <p class="where">{{ workspace.name }}</p>
        <a class="entry" [href]="organisations" (click)="chosen.emit()">
          <app-icon name="cycle" [size]="18" />Your organisations
        </a>
        <a class="entry" [href]="invitations" (click)="chosen.emit()">
          <app-icon name="mail" [size]="18" />Invitations
        </a>
        <hr />
      </nav>
      }
      <div class="entries">
        @if (!nav.held()) {
          <a
            class="entry"
            routerLink="/data-protection"
            [attr.aria-current]="nav.onDataProtection() ? 'page' : null"
            (click)="chosen.emit()"
          >
            <app-icon name="shield" [size]="18" />Data protection
          </a>
        }
        @if (offerDevice() && !theme.followsDevice()) {
          <button class="entry" type="button" (click)="matchDevice()">
            <app-icon name="theme-device" [size]="18" />Match my device
          </button>
        }
        <button class="entry" type="button" (click)="signOut()">
          <app-icon name="sign-out" [size]="18" />Sign out
        </button>
      </div>
    }
  `,
  styleUrl: './account-menu.component.scss',
})
export class AccountMenuComponent {
  protected readonly nav = inject(ShellNav);
  protected readonly theme = inject(ThemeService);

  private readonly onboarding = inject(OnboardingService);
  /** The way back to the set-up, for an administrator, until every step of it was found done. */
  protected readonly setUp = computed(
    () =>
      this.nav.administrator() &&
      !this.nav.held() &&
      !this.onboarding.quiet() &&
      !this.onboarding.memory().setupDone,
  );

  /** The organisation this page is in: there is one on the platform only, and it changes only with a fresh load. */
  protected readonly workspace = workspaceHere();
  private readonly here = inject(HERE);
  /** The account's own pages are in the root place: whole addresses, each a fresh load. */
  protected readonly organisations = this.here.addressOf(null, '/organisations');
  protected readonly invitations = this.here.addressOf(null, '/invitations');

  /** Destinations to list above the account entries. */
  readonly destinations = input<readonly Destination[]>([]);
  /** Offers Match my device, where no Device option is shown beside the panel. */
  readonly offerDevice = input(false);
  /** An entry was chosen: the panel closes. */
  readonly chosen = output();

  protected matchDevice(): void {
    this.theme.matchDevice();
    this.chosen.emit();
  }

  protected signOut(): void {
    this.chosen.emit();
    this.nav.signOut();
  }
}
