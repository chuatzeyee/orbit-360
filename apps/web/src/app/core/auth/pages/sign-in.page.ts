import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { Router } from '@angular/router';
import { firstPageFor } from '../../layout/navigation';
import { SUPPORT_CONTACT } from '../../layout/support-contact';
import { returnAddress } from '../return-address';
import { SessionService } from '../session.service';
import type { Door } from '../../../features/landing/door/door.section';
import { LandingComponent } from '../../../features/landing/landing.component';
import { HERE } from '../../tenant/here';
import { ARRIVAL, SignInChoicesComponent } from './sign-in-choices.component';
import { GoogleAuthProvider } from '../google/google-auth.provider';
import { FRONT_DOOR } from './sign-in-words';

// What the product says about anonymity before anyone signs in. Each cycle sets its
// own minimum, and three is the least it can be.
const COMBINED_IN_GROUPS =
  'Answers from peers and direct reports are shown only as a group, never from fewer than three people';

/**
 * The sign-in page, which is Orbit's front door. At Orbit's own address it is
 * the whole account of the product (the landing): what it does, why to choose
 * it, the ways in at its top and again at its end. At an organisation's
 * address, and where Orbit itself sent the tab on from another site to sign
 * in once more, it is one page of that account (the short door): what Orbit
 * is, a link to the whole account, the ways in (a Google account, or
 * registering an organisation), what the free service allows and what
 * happens to what a person writes. No
 * organisation is named on either, whatever address the page is opened at:
 * an organisation is shown to its members only. A contact is shown only
 * where one is configured.
 *
 * Where the build holds another way of signing in than Google (the test-only
 * build), that provider's own form stands in the place of the ways in.
 */
@Component({
  selector: 'app-sign-in-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgComponentOutlet,
    SignInChoicesComponent,
    LandingComponent,
  ],
  templateUrl: './sign-in.page.html',
  styleUrl: './sign-in.page.scss',
})
export class SignInPage {
  /** The address the person was going to, from the query. */
  readonly returnTo = input<string>();

  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly supportContact = inject(SUPPORT_CONTACT);

  private readonly here = inject(HERE);
  /** Whether Orbit sent the tab on to this site from another: read once, here, for everything the page draws. */
  protected readonly arrived = inject(ARRIVAL)();
  /** The whole account of the product is drawn at Orbit's own address, to somebody who came by themselves. */
  protected readonly landing = this.here.place.slug === null && !this.arrived;
  /** Where the whole account of the product is, for the plain sheet's link to it. */
  protected readonly about = this.landing
    ? null
    : this.here.addressOf(null, '/');

  /** The form of a provider other than Google, where the build holds one; otherwise the ways in are drawn. */
  protected readonly form = computed(() => {
    const provider = this.session.provider();
    return provider && !(provider instanceof GoogleAuthProvider)
      ? provider.signInForm
      : null;
  });
  /** True once it is known how people sign in here: nothing is drawn in the ways' place before. */
  protected readonly known = computed(() => this.session.provider() !== null);
  protected readonly contact = computed(
    () => this.supportContact()?.trim() || null,
  );

  /** What the short sheet says round the ways in; none at Orbit's own address, where the whole account is drawn. */
  protected readonly door = computed<Door | null>(() =>
    this.landing
      ? null
      : {
          heading: FRONT_DOOR.title,
          about: this.about
            ? { href: this.about, words: FRONT_DOOR.about }
            : null,
          contact: this.contact(),
          note: COMBINED_IN_GROUPS,
        },
  );

  constructor() {
    // The provider's form hands the person to the session; the page then moves on, to
    // the address first asked for if it is the product's own, without a reload.
    effect(() => {
      const person = this.session.person();
      if (person) {
        void this.router.navigateByUrl(
          returnAddress(this.returnTo()) ?? firstPageFor(person.role),
          { replaceUrl: true },
        );
      }
    });
  }
}
