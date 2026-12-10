// A section's page: its questions in the order asked, each with the others' figure, the
// person's own mark on the same track, and a line a rater group. One module draws every
// section page; which section is the subject of its entry in the deck.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type { NeueDeckEntry } from '../../deck/deck.types';
import { NeueBarComponent } from '../../scene/neue-bar.component';
import { NeueCountComponent } from '../../scene/neue-count.component';
import { NeuePairComponent } from '../../scene/neue-pair.component';
import { NeueSceneComponent } from '../../scene/neue-scene.component';
import { NeueTicksComponent } from '../../scene/neue-ticks.component';
import { NeueWordsComponent } from '../../scene/neue-words.component';
import {
  type SceneSource,
  sectionCarry,
  titleIdOf,
} from '../../scene/scene.contract';
import { sectionModel } from './section.model';
import { SECTION_WORDS } from './section.words';

/** The rows after this one share its order, so a long section does not keep its reader waiting. */
const LAST_ORDER = 8;

@Component({
  selector: 'app-neue-section-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    NeueBarComponent,
    NeueCountComponent,
    NeuePairComponent,
    NeueSceneComponent,
    NeueTicksComponent,
    NeueWordsComponent,
  ],
  templateUrl: './section.scene.html',
  styleUrl: './section.scene.scss',
})
export class SectionSceneComponent {
  readonly source = input.required<SceneSource>();
  readonly entry = input.required<NeueDeckEntry>();
  readonly arrive = input<number | null>(null);

  protected readonly words = SECTION_WORDS;
  protected readonly model = computed(() =>
    sectionModel(this.source().report, this.entry().subject),
  );
  protected readonly titleId = computed(() => titleIdOf(this.entry().key));
  protected readonly carry = computed(() => sectionCarry(this.entry().key));

  /** The stagger order of a question's row. */
  protected orderOf(at: number): number {
    return 3 + Math.min(at, LAST_ORDER);
  }
}

export const SCENE = SectionSceneComponent;
