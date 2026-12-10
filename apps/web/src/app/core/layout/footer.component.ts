import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { DEMO_ROUTES } from '@orbit360/contract';
import { DialogComponent } from '../../shared/ui';
import { ApiClientService } from '../api/api-client.service';
import { FRESH_LOAD, SIGN_IN_PATH } from '../auth';
import { backendMode } from '../backend/backend-mode';
import { capabilitiesOf } from '../backend/capabilities';
import { DemoKeeping } from '../backend/demo-keeping';
import { ToastService } from '../../shared/services/toast.service';
import { FrontDoor } from '../site/front-door';
import { SiteSettingsStore } from '../site/site-settings.store';
import { ShellNav } from './shell-nav';
import { SUPPORT_CONTACT } from './support-contact';

/** The product's own name: the words of its mark and the start of the notice. */
const PRODUCT = 'Orbit';

/** What is said for each length of time a change lasts; nothing while the browser keeps it. */
const UNKEPT = {
  BROWSER: null,
  TAB: 'This browser is not keeping the demonstration between visits. What you change lasts until this tab is closed.',
  NONE: 'This browser is not keeping the demonstration. What you change is lost when you sign out or load the page again.',
} as const;

const POLICY_LINKS = [
  { kind: 'privacyPolicy', path: '/privacy', label: 'Privacy policy' },
  { kind: 'termsOfUse', path: '/terms', label: 'Terms of use' },
] as const;

/** The first e-mail address in a contact line, which the help link writes to. */
const ADDRESS = /[^\s<>"'(),;:]+@[^\s<>"'(),;:]+\.[^\s<>"'(),;:]+/;

/**
 * The footer of every page: columns of link groups
 * under small headings, holding only the places this person may go (the same list the
 * rail and the tab bar read), then a hairline and a bottom row with the product's mark, the
 * copyright statement of the site settings where there is one, what the product is, the plain
 * statement that the demonstration's people and data are invented, and the two policies, which anybody may read. Signed out, no link groups show: the person is on the sign-in page already. Where a support contact is
 * configured for the environment it joins the Account group: bound as
 * text and never as markup, and a link only to the e-mail address it holds.
 *
 * The bottom row also holds the one control that puts the demonstration back as it
 * started: asked once more first, because it discards what the visitor changed.
 *
 * Where the browser does not keep the demonstration between visits, a line says how
 * long a change will last, since signing out and resetting both load the page afresh.
 */
@Component({
  selector: 'app-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DialogComponent],
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.scss',
})
export class FooterComponent {
  private readonly configured = inject(SUPPORT_CONTACT);
  protected readonly nav = inject(ShellNav);

  private readonly api = inject(ApiClientService);
  private readonly freshLoad = inject(FRESH_LOAD);
  private readonly toasts = inject(ToastService);
  private readonly site = inject(SiteSettingsStore);
  private readonly door = inject(FrontDoor);

  protected readonly product = PRODUCT;
  /**
   * Whether this tab is the demonstration's. Only there does the footer say
   * that every person is invented, and only there can everything be reset:
   * on the platform the people are real and nothing is put back. At the
   * front door of a build that offers Google sign-in it says neither, until
   * the demonstration is asked for.
   */
  protected readonly demo = computed(
    () =>
      capabilitiesOf(backendMode()).has('demoTools') && !this.door.orbitOnly(),
  );
  protected readonly asking = signal(false);
  protected readonly resetting = signal(false);

  /** Restores the invented data, then loads the sign-in page afresh: nothing the page held is kept. */
  protected reset(): void {
    if (this.resetting()) {
      return;
    }
    this.resetting.set(true);
    this.api.post(DEMO_ROUTES.reset, null).subscribe({
      next: () => this.freshLoad(SIGN_IN_PATH),
      error: () => {
        this.resetting.set(false);
        this.asking.set(false);
        this.toasts.fail('The demonstration could not be reset. Try again.');
      },
    });
  }

  private readonly keeping = inject(DemoKeeping);

  /** How long a change lasts, said only where it is less than between visits. */
  protected readonly unkept = computed(() => UNKEPT[this.keeping.lasting()]);

  /** The copyright statement the site settings give: one line of text, or nothing where it is empty. */
  protected readonly copyright = computed(() =>
    this.door.orbitOnly()
      ? null
      : this.site.settings()?.copyrightLine.trim() || null,
  );

  /**
   * The policies linked to. The demonstration links to both, written or not:
   * the page of one that is not written says so. In a workspace of the
   * platform a member is shown only a policy that has words in it, and at
   * the front door of a build that offers Google sign-in there is no
   * company whose policies they could be.
   */
  protected readonly policies = computed(() => {
    if (this.demo()) {
      return POLICY_LINKS;
    }
    const settings = this.site.settings();
    if (this.door.orbitOnly() || !this.nav.person() || !settings) {
      return [];
    }
    return POLICY_LINKS.filter(({ kind }) =>
      JSON.stringify(settings[kind].content).includes('"text":"'),
    );
  });

  /** The configured contact, or nothing where none is configured or it is blank. */
  protected readonly contact = computed(
    () => this.configured()?.trim() || null,
  );
  /** A mailto: address for the contact, when the contact holds an e-mail address. */
  protected readonly mailto = computed(() => {
    const address = this.contact()?.match(ADDRESS)?.[0];
    return address ? `mailto:${address}` : null;
  });
}
