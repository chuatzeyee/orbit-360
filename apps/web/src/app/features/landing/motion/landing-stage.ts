import { InjectionToken } from '@angular/core';

/**
 * What a part of the front door asks of the page's motion: to play its
 * entrance again, or to open it by one of the reel's page turns. The page
 * provides it; before the page has started its motion, and under reduced
 * motion, both are nothing.
 */
export interface LandingStage {
  /** Whether anything on the page moves. */
  moves(): boolean;
  /** Runs once the page's motion has started, at once where it already has; never where nothing moves. */
  whenMoving(run: () => void): void;
  replay(part: HTMLElement): void;
  turn(part: HTMLElement, kind: 'rise' | 'wipe' | 'split' | 'cut'): void;
}

export const LANDING_STAGE = new InjectionToken<LandingStage>('LANDING_STAGE');
