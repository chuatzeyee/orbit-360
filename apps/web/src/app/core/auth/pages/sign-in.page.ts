import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { Router } from '@angular/router';
import {
  IconComponent,
  SignInDiagramComponent,
  type IconName,
} from '../../../shared/ui';
import { firstPageFor } from '../../layout/navigation';
import { SUPPORT_CONTACT } from '../../layout/support-contact';
import { LookService } from '../../theme/look.service';
import { returnAddress } from '../return-address';
import { SessionService } from '../session.service';
import { InstrumentSignInComponent } from './instrument-sign-in.component';
import { SignInChoicesComponent } from './sign-in-choices.component';
import { GoogleAuthProvider } from '../google/google-auth.provider';
import { FRONT_DOOR } from './sign-in-words';

// What the product says about anonymity before anyone signs in: the general sentences
// of the design. Each cycle sets its own minimum, and three is the least it can be.
// They move to the one module of anonymity sentences when the design system builds it.
const WHAT_HAPPENS = [
  {
    icon: 'group-peer',
    title: 'Combined in groups',
    text: 'As a peer or a direct report, your answers are combined with the rest of that group, and shown only when enough of you respond: at least the minimum the cycle sets, never fewer than three.',
  },
  {
    icon: 'group-manager',
    title: 'Managers are named',
    text: 'As someone’s manager, your answers are shown with your name.',
  },
  {
    icon: 'comment',
    title: 'Comments word for word',
    text: 'Comments are shown word for word, so leave out anything that would identify you.',
  },
] as const satisfies readonly { icon: IconName; title: string; text: string }[];

/**
 * The sign-in page, which is Orbit's front door: what Orbit is, the ways in
 * (a Google account, or registering an organisation), what the free service
 * allows and what happens to what a person writes. No organisation is named
 * here, whatever address the page is opened at: an organisation is shown to
 * its members only. It shows a contact only where one is configured.
 *
 * Where the build holds another way of signing in than Google (the test-only
 * build), that provider's own form stands in the place of the ways in.
 *
 * The page is the one place that reads the look: under Instrument it draws the
 * Instrument composition round the same ways in, and otherwise the Luminous one.
 */
@Component({
  selector: 'app-sign-in-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgComponentOutlet,
    NgTemplateOutlet,
    SignInChoicesComponent,
    IconComponent,
    SignInDiagramComponent,
    InstrumentSignInComponent,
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

  protected readonly look = inject(LookService).look;
  protected readonly facts = WHAT_HAPPENS;
  protected readonly door = FRONT_DOOR;
  /** The small print of the Instrument sheet: the product's sentence on combined answers. */
  protected readonly combinedInGroups = WHAT_HAPPENS[0].text;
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
