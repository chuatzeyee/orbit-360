import { Injectable, signal } from '@angular/core';

/**
 * Whether the page shown runs edge to edge: the main region gives up its
 * measure and its padding, the signed-out bar lies over the top of the page
 * and the footer follows with no gap. A page asks for it while it is drawn
 * and gives it back when it goes. It is a fact of the page and not of its
 * address: the sign-in address is the front door at Orbit's own place and a
 * plain sheet at an organisation's.
 */
@Injectable({ providedIn: 'root' })
export class PageBleed {
  readonly on = signal(false);
}
