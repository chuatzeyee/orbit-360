import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  computed,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/ui';
import { workspaceHere } from '../platform/workspace.store';
import { HERE } from '../tenant/here';
import { type Look, LookService } from '../theme/look.service';

/** What the account menu calls the step to each look. */
const LOOK_WORDS: Readonly<Record<Look, string>> = {
  luminous: 'Luminous look',
  instrument: 'Instrument look',
  'instrument-luminous': 'Hybrid look',
};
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
        @if (offerDevice() && !theme.followsDevice()) {
          <button class="entry" type="button" (click)="matchDevice()">
            <app-icon name="theme-device" [size]="18" />Match my device
          </button>
        }
        @if (!nav.held()) {
          <button class="entry" type="button" (click)="switchLook()">
            <app-icon name="preview" [size]="18" />{{ nextLookWords() }}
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
  protected readonly look = inject(LookService);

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

  /** The entry names the look that comes next in the round. */
  protected readonly nextLookWords = computed(
    () => LOOK_WORDS[this.look.next()],
  );

  /** Shows the next look, for the A/B comparison, and closes the panel. */
  protected switchLook(): void {
    this.look.toggle();
    this.chosen.emit();
  }

  protected signOut(): void {
    this.chosen.emit();
    this.nav.signOut();
  }
}
