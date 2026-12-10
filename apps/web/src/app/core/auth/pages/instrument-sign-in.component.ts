import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { type DialGroup, TickDialComponent } from '../../../shared/ui';
import { CompanyMarkComponent } from '../../site/company-mark.component';
import { SIGN_IN_LEAD } from './sign-in-words';

// The figure beside the form: a dial of forms in, four
// rater groups round, the needle part of the way. It is a picture of what the product
// counts, not a count: the figures are the design's own, and the figure is decorative.
const DIAL_GROUPS: readonly DialGroup[] = [
  { n: 24, done: 24, tone: 'self' },
  { n: 24, done: 19, tone: 'manager' },
  { n: 32, done: 17, tone: 'peer' },
  { n: 16, done: 7, tone: 'report' },
];
const DIAL_SIZE = 380;
const NEEDLE_AT = 0.64;

/**
 * The sign-in page in the Instrument look: the dial on
 * the left, and on the right a plain sheet with the brand line, the one Fraunces title,
 * the lead, the ways in, the help line and the small print. The ways in are the
 * page's own, drawn whole in the sheet: nothing of signing in happens here.
 */
@Component({
  selector: 'app-instrument-sign-in',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TickDialComponent, CompanyMarkComponent],
  templateUrl: './instrument-sign-in.component.html',
  styleUrl: './instrument-sign-in.component.scss',
})
export class InstrumentSignInComponent {
  /** True once the demonstration is chosen: the sheet then says so and names its people's title. */
  readonly demonstration = input.required<boolean>();
  /** The configured support contact, as text, or none. */
  readonly contact = input.required<string | null>();
  /** The small print under the sheet: the product's sentence on combined answers. */
  readonly note = input.required<string>();
  /** What is said under the title before the demonstration is chosen. */
  readonly lead = input<string>(SIGN_IN_LEAD.google);
  /** False at the front door of a build that offers Google sign-in: no company is named there. */
  readonly company = input(true);

  protected readonly dialGroups = DIAL_GROUPS;
  protected readonly dialSize = DIAL_SIZE;
  protected readonly needleAt = NEEDLE_AT;
}
