// Strengths and areas to grow: the lists the server made, strengths beside areas to
// grow, each item with the server's figure or sentence and its mark on the scale.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import { uniqueName } from '../../../../../shared/ui';
import type { NeueDeckEntry } from '../../deck/deck.types';
import { NeueCountComponent } from '../../scene/neue-count.component';
import { NeuePairComponent } from '../../scene/neue-pair.component';
import { NeueSceneComponent } from '../../scene/neue-scene.component';
import { NeueWordsComponent } from '../../scene/neue-words.component';
import { type SceneSource, titleIdOf } from '../../scene/scene.contract';
import { standoutsModel } from './standouts.model';
import { STANDOUTS_WORDS } from './standouts.words';

@Component({
  selector: 'app-neue-standouts-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    NeueCountComponent,
    NeuePairComponent,
    NeueSceneComponent,
    NeueWordsComponent,
  ],
  templateUrl: './standouts.scene.html',
  styleUrl: './standouts.scene.scss',
})
export class StandoutsSceneComponent {
  readonly source = input.required<SceneSource>();
  readonly entry = input.required<NeueDeckEntry>();
  readonly arrive = input<number | null>(null);

  protected readonly words = STANDOUTS_WORDS;
  protected readonly model = computed(() =>
    standoutsModel(this.source().report),
  );
  protected readonly titleId = computed(() => titleIdOf(this.entry().key));
  protected readonly ids = {
    strengths: uniqueName('nv-standouts-strengths'),
    grow: uniqueName('nv-standouts-grow'),
  };
  /** The two columns as the template draws them: strengths, then areas to grow. */
  protected readonly columns = computed(() => {
    const { strengths, grow } = this.model();
    return [
      {
        id: this.ids.strengths,
        side: 'strengths',
        name: this.words.strengths,
        items: strengths,
      },
      {
        id: this.ids.grow,
        side: 'grow',
        name: this.words.grow,
        items: grow,
      },
    ] as const;
  });
}

export const SCENE = StandoutsSceneComponent;
