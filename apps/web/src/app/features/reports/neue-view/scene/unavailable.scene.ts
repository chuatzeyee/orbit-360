// The scene that says a page could not be loaded when its scene's chunk does not
// arrive: the frame, the page's name as its title, and the words. It travels with the
// stage's own chunk, so the stage always has something to draw and its controls keep
// working around it.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type { NeueDeckEntry } from '../deck/deck.types';
import { NEUE_WORDS } from '../neue.words';
import { NeueSceneComponent } from './neue-scene.component';
import {
  type SceneModule,
  type SceneSource,
  titleIdOf,
} from './scene.contract';

@Component({
  selector: 'app-neue-unavailable-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueSceneComponent],
  template: `
    <app-neue-scene [entry]="entry()">
      <div class="nv-wrap nv-lay nv-lay--stack">
        <h2 class="nv-title" [id]="titleId()" tabindex="-1">
          {{ entry().name }}
        </h2>
        <p class="nv-lede">{{ words.unavailable }}</p>
      </div>
    </app-neue-scene>
  `,
})
export class UnavailableSceneComponent {
  /** Always null: the scene is drawn only where nothing loaded. */
  readonly source = input<SceneSource | null>(null);
  readonly entry = input.required<NeueDeckEntry>();
  readonly arrive = input<number | null>(null);

  protected readonly words = NEUE_WORDS;
  protected readonly titleId = computed(() => titleIdOf(this.entry().key));
}

/** What the store hands the stage when a scene's chunk could not be fetched. */
export const UNAVAILABLE: SceneModule = { SCENE: UnavailableSceneComponent };
