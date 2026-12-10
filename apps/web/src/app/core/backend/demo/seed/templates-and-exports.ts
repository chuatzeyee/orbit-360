import type { DemoState } from '../state';
import { seedSiteSettings } from './site-settings';

/**
 * What this track adds to the state the demonstration begins with. It is
 * given the state already built and puts new values in place; `now` is the
 * moment every date of the seed is counted from.
 */
export function extendSeed(state: DemoState, now: Date): void {
  state.settings = { ...state.settings, site: seedSiteSettings(now) };
}
