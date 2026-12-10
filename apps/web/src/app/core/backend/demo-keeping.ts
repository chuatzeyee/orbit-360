import { Injectable, signal } from '@angular/core';
import type { Lasting } from './demo-events';

/**
 * How long what the visitor changes will last, as the backend last found it.
 * The interceptor sets it after every answer; the footer says so when it is
 * anything less than between visits, because signing out and resetting both
 * load the page afresh.
 */
@Injectable({ providedIn: 'root' })
export class DemoKeeping {
  readonly lasting = signal<Lasting>('BROWSER');
}
