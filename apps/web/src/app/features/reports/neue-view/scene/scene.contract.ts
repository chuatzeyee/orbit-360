// The contract of a scene of Neue: what a scene receives, what its module exports and
// what it may ask of the stage. The report's shell reads NEUE_SCENE_LOADERS from here
// as a value, so this file imports types and one token maker, and no code of any scene.
import { InjectionToken, type Signal, type Type } from '@angular/core';
import type { RateeReportDetail, RaterGroupType } from '@orbit360/contract';
import type {
  NeueDeck,
  NeueDeckEntry,
  NeuePageKey,
  NeueSceneModule,
} from '../deck/deck.types';
import type { Kinds, NeueEngine } from '../engine/engine.contract';

/** What a scene draws from: the report, the deck built from it, and its own page of that deck. */
export interface SceneSource {
  readonly report: RateeReportDetail;
  readonly deck: NeueDeck;
  readonly entry: NeueDeckEntry;
}

/** What a scene's chunk exports: its component, and its own entrances where it has any. */
export interface SceneModule {
  readonly SCENE: Type<unknown>;
  readonly KINDS?: Kinds;
}

export type SceneLoader = () => Promise<SceneModule>;

/**
 * What a scene may ask of the stage. Provided by the stage. `motion` is for a scene's
 * own small moves: the tokens and the reduced-motion reading, never a number of its own.
 */
export interface NeueNav {
  goTo(page: NeuePageKey): void;
  readonly motion: Pick<NeueEngine, 't' | 'reduced'>;
  /** The copyright line of the report's template, which ends every page on a narrow stage; `null` for none. */
  readonly copyright: Signal<string | null>;
}

export const NEUE_NAV = new InjectionToken<NeueNav>('NEUE_NAV');

/**
 * The loaders the stage reads, one a scene module. No default: the branch of the
 * report's shell provides the registry, a spec provides stand-ins. Nothing under
 * neue-view/ imports the registry itself.
 */
export const NEUE_SCENE_LOADERS = new InjectionToken<
  Readonly<Record<NeueSceneModule, SceneLoader>>
>('NEUE_SCENE_LOADERS');

/** The id of a scene's title, which labels its section and takes focus after a jump. */
export const titleIdOf = (key: NeuePageKey): string => `nv-t-${key}`;

/** The carry name of each rater group, in the fixed order of the groups. */
export const WHO_CARRY: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'who-0',
  MANAGER: 'who-1',
  PEER: 'who-2',
  DIRECT_REPORT: 'who-3',
};

/** The carry name of a section's title, shared by its row of the overall picture and its own page. */
export const sectionCarry = (key: NeuePageKey): string => `sec-${key}`;
