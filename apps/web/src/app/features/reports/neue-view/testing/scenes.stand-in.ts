// Test support. A registry with no real scene in it: every module loads one plain scene,
// the frame and a title holding the key, so a spec of the stage or of the store has no
// scene module in its build. Nothing in the application imports it.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type { NeueDeckEntry, NeueSceneModule } from '../deck/deck.types';
import { NeueSceneComponent } from '../scene/neue-scene.component';
import {
  type SceneLoader,
  type SceneModule,
  type SceneSource,
  titleIdOf,
} from '../scene/scene.contract';

@Component({
  selector: 'app-neue-stand-in-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueSceneComponent],
  template: `
    <app-neue-scene [entry]="entry()">
      <h2 class="nv-title" [id]="titleId()" tabindex="-1">{{ entry().key }}</h2>
    </app-neue-scene>
  `,
})
export class StandInSceneComponent {
  readonly source = input<SceneSource | null>(null);
  readonly entry = input.required<NeueDeckEntry>();
  readonly arrive = input<number | null>(null);

  protected readonly titleId = computed(() => titleIdOf(this.entry().key));
}

const STAND_IN: SceneModule = { SCENE: StandInSceneComponent };
const standIn: SceneLoader = () => Promise.resolve(STAND_IN);

const MODULES: readonly NeueSceneModule[] = [
  'cover',
  'how-to-read',
  'overall',
  'section',
  'standouts',
  'comments',
  'closing',
];

/** A loader for every scene module: the plain scene, or the one a spec hands in for a module. */
export function standInScenes(
  over: Partial<Record<NeueSceneModule, SceneLoader>> = {},
): Readonly<Record<NeueSceneModule, SceneLoader>> {
  return Object.fromEntries(
    MODULES.map((name) => [name, over[name] ?? standIn]),
  ) as Record<NeueSceneModule, SceneLoader>;
}
