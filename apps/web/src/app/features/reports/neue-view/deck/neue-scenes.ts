// The registry of Neue's scenes: one lazy loader a scene module, so a scene's code (and
// its own entrances) travels in its own chunk. Imported only by the branch of the
// report shell, which provides it as NEUE_SCENE_LOADERS, and by its own spec: nothing
// else under neue-view/ may import it, so no other spec has every scene module in its
// build.
import type { SceneLoader } from '../scene/scene.contract';
import type { NeueSceneModule } from './deck.types';

export const NEUE_SCENES: Readonly<Record<NeueSceneModule, SceneLoader>> = {
  cover: () => import('../scenes/cover/cover.scene'),
  'how-to-read': () => import('../scenes/how-to-read/how-to-read.scene'),
  overall: () => import('../scenes/overall/overall.scene'),
  section: () => import('../scenes/section/section.scene'),
  standouts: () => import('../scenes/standouts/standouts.scene'),
  comments: () => import('../scenes/comments/comments.scene'),
  closing: () => import('../scenes/closing/closing.scene'),
};
