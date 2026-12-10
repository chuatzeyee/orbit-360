// The seam through which the stage gets its engine: a factory, so that the engine is
// built over the stage's own element once that element is drawn. A spec provides one
// built on fixed tokens, or a fake.
import { InjectionToken } from '@angular/core';
import type { NeueEngine } from './engine.contract';
import { ReelEngine } from './reel-engine';

export type EngineFactory = (
  stage: HTMLElement,
  chrome: () => HTMLElement | null,
) => NeueEngine;

/** The engine of the stage: the reel engine, over the tokens the stage's element declares. */
export const NEUE_ENGINE = new InjectionToken<EngineFactory>('NEUE_ENGINE', {
  providedIn: 'root',
  factory: () => (stage, chrome) => new ReelEngine(stage, chrome),
});
