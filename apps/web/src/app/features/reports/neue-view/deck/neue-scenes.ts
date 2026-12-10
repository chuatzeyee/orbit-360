// The registry of Neue's scenes: one lazy loader a scene module, so the scene's code (and
// its own entrances) travels in its own chunk. Imported only by the branch of the
// report shell, which provides it as NEUE_SCENE_LOADERS, and by its own spec: nothing
// else under neue-view/ may import it, so no other spec has the scene module in its
// build.
import type { SceneLoader } from '../scene/scene.contract';
import type { NeueSceneModule } from './deck.types';

export const NEUE_SCENES: Readonly<Record<NeueSceneModule, SceneLoader>> = {
  design: () => import('../scene/design-page.scene'),
};
