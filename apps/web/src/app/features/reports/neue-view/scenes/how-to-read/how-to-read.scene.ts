// How to read the report: who answered, how anonymity works for the groups this cycle
// uses, and the scale. Every word is the words file's or the report's.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import { uniqueName } from '../../../../../shared/ui';
import type { NeueDeckEntry } from '../../deck/deck.types';
import { NeueBarComponent } from '../../scene/neue-bar.component';
import { NeueGroupsComponent } from '../../scene/neue-groups.component';
import { NeueSceneComponent } from '../../scene/neue-scene.component';
import { NeueWordsComponent } from '../../scene/neue-words.component';
import { type SceneSource, titleIdOf } from '../../scene/scene.contract';
import { howToReadModel } from './how-to-read.model';
import { HOW_WORDS } from './how-to-read.words';

@Component({
  selector: 'app-neue-how-to-read-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    NeueBarComponent,
    NeueGroupsComponent,
    NeueSceneComponent,
    NeueWordsComponent,
  ],
  templateUrl: './how-to-read.scene.html',
  styleUrl: './how-to-read.scene.scss',
})
export class HowToReadSceneComponent {
  readonly source = input.required<SceneSource>();
  readonly entry = input.required<NeueDeckEntry>();
  readonly arrive = input<number | null>(null);

  protected readonly words = HOW_WORDS;
  protected readonly model = computed(() =>
    howToReadModel(this.source().report),
  );
  protected readonly titleId = computed(() => titleIdOf(this.entry().key));
  /** The ids of the three headings, which name their parts. */
  protected readonly ids = {
    who: uniqueName('nv-how-who'),
    anonymity: uniqueName('nv-how-anonymity'),
    scale: uniqueName('nv-how-scale'),
  };
}

export const SCENE = HowToReadSceneComponent;
