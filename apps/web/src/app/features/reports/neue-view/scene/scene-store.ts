// What the stage loads a scene through: the module of the scene that draws a page,
// once each, and the page's source, which is the report, its deck and the page's entry.
// The loaders are handed in (NEUE_SCENE_LOADERS), never imported, so nothing that uses
// the store has a real scene in its build.
import type { RateeReportDetail } from '@orbit360/contract';
import { entryOf } from '../deck/deck-walk';
import type {
  NeueDeck,
  NeueDeckEntry,
  NeuePageKey,
  NeueSceneModule,
} from '../deck/deck.types';
import type { SceneLoader, SceneModule, SceneSource } from './scene.contract';
import { UNAVAILABLE } from './unavailable.scene';

export interface LoadedScene {
  /** The page that was asked for, as the deck holds it: an unknown key is the first page's. */
  readonly asked: NeuePageKey;
  readonly entry: NeueDeckEntry;
  readonly module: SceneModule;
  /** Null when the scene's module did not load. */
  readonly source: SceneSource | null;
}

export class SceneStore {
  private readonly modules = new Map<
    NeueSceneModule,
    Promise<SceneModule | null>
  >();

  constructor(
    private readonly loaders: Readonly<Record<NeueSceneModule, SceneLoader>>,
    private readonly report: () => RateeReportDetail,
    private readonly deck: () => NeueDeck,
  ) {}

  /**
   * The scene of a page: its module, memoised, and its source, built from the report
   * and the deck in hand when the module has arrived. A module that does not load gives
   * the stage's own scene that says so with a null source, and is not memoised: the
   * next request asks the loader again. That is as far as the store goes. A browser may
   * not fetch a script again in a document where its fetch has failed once, so there
   * the page stays unavailable until the report is reloaded. It never rejects.
   */
  async load(key: NeuePageKey): Promise<LoadedScene> {
    const asked = entryOf(this.deck(), key);
    const module = await this.module(asked.module);
    // The deck in hand now: the report may have changed while the module was on its way.
    const deck = this.deck();
    const entry = entryOf(deck, asked.key);
    return module
      ? {
          asked: entry.key,
          entry,
          module,
          source: { report: this.report(), deck, entry },
        }
      : { asked: entry.key, entry, module: UNAVAILABLE, source: null };
  }

  /** The module of a scene, asked for once; nothing of a report is kept here. */
  private module(name: NeueSceneModule): Promise<SceneModule | null> {
    const known = this.modules.get(name);
    if (known) {
      return known;
    }
    const loading = this.loaders[name]().catch(() => null);
    this.modules.set(name, loading);
    void loading.then((module) => {
      if (module === null && this.modules.get(name) === loading) {
        // A load that failed is not kept.
        this.modules.delete(name);
      }
    });
    return loading;
  }
}
