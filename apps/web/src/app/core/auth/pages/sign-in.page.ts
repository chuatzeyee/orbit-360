import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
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
import { CompanyMarkComponent } from '../../site/company-mark.component';
import { FrontDoor, GOOGLE_OFFERED } from '../../site/front-door';
import { SUPPORT_CONTACT } from '../../layout/support-contact';
import { LookService } from '../../theme/look.service';
import { returnAddress } from '../return-address';
import { SessionService } from '../session.service';
import { InstrumentSignInComponent } from './instrument-sign-in.component';
import { SignInChoicesComponent } from './sign-in-choices.component';
import { SIGN_IN_LEAD } from './sign-in-words';

// What the product says about anonymity before anyone signs in: the general sentences
// of the design. Three is the least a cycle's minimum can be.
// They move to the one module of anonymity sentences when the design system builds it.
const WHAT_HAPPENS = [
  {
    icon: 'group-peer',
    title: 'Combined in groups',
    text: 'As a peer or a direct report, your answers are combined with the rest of that group, and shown only when three or more of you respond.',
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
 * The sign-in page: two ways in. With a Google account, to the platform; or
 * the demonstration, whose provider then supplies its form (the invented
 * people) in the same place. It shows a contact only where one is configured.
 * Nothing about registering or recovering a password is drawn: Orbit keeps none.
 *
 * The page is the one place that reads the look: under Instrument it draws the
 * Instrument composition round the same provider's form, and otherwise the Luminous one.
 */
@Component({
  selector: 'app-sign-in-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgComponentOutlet,
    NgTemplateOutlet,
    SignInChoicesComponent,
    CompanyMarkComponent,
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
  private readonly door = inject(FrontDoor);
  private readonly router = inject(Router);
  private readonly supportContact = inject(SUPPORT_CONTACT);

  protected readonly look = inject(LookService).look;
  protected readonly facts = WHAT_HAPPENS;
  /** The small print of the Instrument sheet: the product's sentence on combined answers. */
  protected readonly combinedInGroups = WHAT_HAPPENS[0].text;
  protected readonly form = computed(
    () => this.session.provider()?.signInForm ?? null,
  );
  protected readonly contact = computed(
    () => this.supportContact()?.trim() || null,
  );
  /** True once "Try the demonstration" is pressed: its people take the place of the two choices. */
  protected readonly demonstration = this.door.demonstrationChosen;
  /** No company is named at the front door of a build that offers Google sign-in. */
  protected readonly orbitOnly = this.door.orbitOnly;
  protected readonly lead = inject(GOOGLE_OFFERED)
    ? SIGN_IN_LEAD.google
    : SIGN_IN_LEAD.demonstrationOnly;

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  /** Shows the demonstration's people, or goes back to the two choices; focus follows to the new title. */
  protected choose(demonstration: boolean): void {
    this.demonstration.set(demonstration);
    afterNextRender(
      () =>
        (
          this.host.querySelector('input') ??
          this.host.querySelector<HTMLElement>('h1')
        )?.focus(),
      { injector: this.injector },
    );
  }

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
