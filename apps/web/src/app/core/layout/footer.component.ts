import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ShellNav } from './shell-nav';
import { SUPPORT_CONTACT } from './support-contact';

/** The product's own name: the words of its mark and the start of the notice. */
const PRODUCT = 'Orbit 360';

/** The first e-mail address in a contact line, which the help link writes to. */
const ADDRESS = /[^\s<>"'(),;:]+@[^\s<>"'(),;:]+\.[^\s<>"'(),;:]+/;

/**
 * The footer of every page: columns of link groups
 * under small headings, holding only the places this person may go (the same list the
 * rail and the tab bar read), then a hairline and a bottom row with the product's mark and the
 * notice that this is a demonstration. Signed out, no link groups show: the person is on the sign-in page already. Where a support contact is
 * configured for the environment it joins the Account group: bound as
 * text and never as markup, and a link only to the e-mail address it holds.
 */
@Component({
  selector: 'app-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.scss',
})
export class FooterComponent {
  private readonly configured = inject(SUPPORT_CONTACT);
  protected readonly nav = inject(ShellNav);

  protected readonly product = PRODUCT;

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
