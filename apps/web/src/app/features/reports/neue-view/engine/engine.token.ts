// The seam through which the stage gets its engine: a factory, so that the engine is
// built over the stage's own element once that element is drawn. A spec provides one
// built on fixed tokens, or a fake.
import { InjectionToken } from '@angular/core';
import type { NeueEngine } from './engine.contract';
import { ReelEngine } from './reel-engine';
import { paced, readTokens } from './tokens';

/** `pace` is the theme's multiplier on the durations and the stagger. */
export type EngineFactory = (
  stage: HTMLElement,
  chrome: () => HTMLElement | null,
  pace?: number,
) => NeueEngine;

/** The engine of the stage: the reel engine, over the tokens the stage's element declares. */
export const NEUE_ENGINE = new InjectionToken<EngineFactory>('NEUE_ENGINE', {
  providedIn: 'root',
  factory:
    () =>
    (stage, chrome, pace = 1) =>
      new ReelEngine(stage, chrome, paced(readTokens(stage), pace)),
});
