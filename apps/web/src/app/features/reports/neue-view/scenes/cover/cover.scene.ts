// The cover of the reel: the person's name as the title, carried in from the splash,
// the cycle and the template, and the orbit of who answered.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type { NeueDeckEntry } from '../../deck/deck.types';
import type { Kinds } from '../../engine/engine.contract';
import { NeueCountComponent } from '../../scene/neue-count.component';
import { NeueSceneComponent } from '../../scene/neue-scene.component';
import { NeueWordsComponent } from '../../scene/neue-words.component';
import { type SceneSource, titleIdOf } from '../../scene/scene.contract';
import { coverModel } from './cover.model';
import { COVER_WORDS } from './cover.words';
import { ORBIT_KINDS } from './orbit.kind';

/** How far out the innermost ring stands, and how far each next one stands beyond it, in hundredths of the figure's width. */
const INNER = 18;
const APART = 9;

@Component({
  selector: 'app-neue-cover-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueCountComponent, NeueSceneComponent, NeueWordsComponent],
  templateUrl: './cover.scene.html',
  styleUrl: './cover.scene.scss',
})
export class CoverSceneComponent {
  readonly source = input.required<SceneSource>();
  readonly entry = input.required<NeueDeckEntry>();
  readonly arrive = input<number | null>(null);

  protected readonly words = COVER_WORDS;
  protected readonly model = computed(() => coverModel(this.source().report));
  protected readonly titleId = computed(() => titleIdOf(this.entry().key));

  /** The radius of a ring: self stands nearest the middle, each later group further out. */
  protected radiusOf(at: number): string {
    return `${INNER + at * APART}cqw`;
  }
}

export const SCENE = CoverSceneComponent;
export const KINDS: Kinds = ORBIT_KINDS;
