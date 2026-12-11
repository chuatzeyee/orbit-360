import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { can } from '../backend/capabilities';
import { FIXTURE_DOOR } from '../backend/backend.interceptor';
import { SiteSettingsStore } from '../site/site-settings.store';
import { HERE } from '../tenant/here';
import { ShellNav } from './shell-nav';
import { SUPPORT_CONTACT } from './support-contact';

/** The product's own name: the words of its mark and the start of the notice. */
const PRODUCT = 'Orbit';

const POLICY_LINKS = [
  { kind: 'privacyPolicy', path: '/privacy', label: 'Privacy policy' },
  { kind: 'termsOfUse', path: '/terms', label: 'Terms of use' },
] as const;

/** The first e-mail address in a contact line, which the help link writes to. */
const ADDRESS = /[^\s<>"'(),;:]+@[^\s<>"'(),;:]+\.[^\s<>"'(),;:]+/;

/**
 * The footer of every page: columns of link groups under small headings,
 * holding only the places this person may go (the same list the rail and the
 * tab bar read), then a bottom row with the product's mark, the copyright
 * statement of the organisation's settings where there is one, what the
 * product is, the organisation's policies and Orbit's own two documents,
 * (on the platform the Account group also leads out of the organisation, to
 * the account's own organisations and invitations)
 * which anybody may read. Signed out, no link groups show and no
 * organisation is named: the page is Orbit's alone. Where a support contact
 * is configured it joins the Account group: bound as text and never as
 * markup, and a link only to the e-mail address it holds.
 */
@Component({
  selector: 'app-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, NgComponentOutlet],
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.scss',
})
export class FooterComponent {
  private readonly configured = inject(SUPPORT_CONTACT);
  protected readonly nav = inject(ShellNav);
  private readonly site = inject(SiteSettingsStore);

  protected readonly product = PRODUCT;
  private readonly here = inject(HERE);
  /**
   * The account's own pages (its organisations, leaving, deleting, its
   * invitations) are in the root place, outside any organisation: whole
   * addresses, each a fresh load. Only the platform has them.
   */
  protected readonly account = can('workspaces')
    ? {
        organisations: this.here.addressOf(null, '/organisations'),
        invitations: this.here.addressOf(null, '/invitations'),
      }
    : null;
  /** What the test-only build draws in the bottom row; nothing in the build that ships. */
  protected readonly tools = inject(FIXTURE_DOOR)?.footerTools ?? null;

  /** The copyright statement of the organisation a person is signed in to: one line of text, or nothing. */
  protected readonly copyright = computed(() =>
    this.nav.person()
      ? this.site.settings()?.copyrightLine.trim() || null
      : null,
  );

  /**
   * The organisation's policies linked to: for a signed-in person, each
   * policy that has words in it. Signed out there is no organisation whose
   * policies they could be.
   */
  protected readonly policies = computed(() => {
    if (!this.nav.person()) {
      return [];
    }
    if (can('policiesAlwaysLinked')) {
      return POLICY_LINKS;
    }
    const settings = this.site.settings();
    return !settings
      ? []
      : POLICY_LINKS.filter(({ kind }) =>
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
