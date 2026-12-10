// A page of comments: one question, and what each group wrote in answer, word for word.
// One module draws every comments page; which question is the subject of its entry.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type { NeueDeckEntry } from '../../deck/deck.types';
import { NeueQuoteComponent } from '../../scene/neue-quote.component';
import { NeueSceneComponent } from '../../scene/neue-scene.component';
import { NeueWordsComponent } from '../../scene/neue-words.component';
import { type SceneSource, titleIdOf } from '../../scene/scene.contract';
import { commentsModel } from './comments.model';

/** The comments after this one share its order: a long page does not keep its reader waiting. */
const LAST_ORDER = 12;

@Component({
  selector: 'app-neue-comments-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueQuoteComponent, NeueSceneComponent, NeueWordsComponent],
  templateUrl: './comments.scene.html',
  styleUrl: './comments.scene.scss',
})
export class CommentsSceneComponent {
  readonly source = input.required<SceneSource>();
  readonly entry = input.required<NeueDeckEntry>();
  readonly arrive = input<number | null>(null);

  protected readonly model = computed(() =>
    commentsModel(this.source().report, this.entry().subject),
  );
  protected readonly titleId = computed(() => titleIdOf(this.entry().key));
  /** Each group with the stagger order of its first comment, counted down the page. */
  protected readonly groups = computed(() => {
    let before = 0;
    return this.model().groups.map((group) => {
      const first = before;
      before += group.comments.length;
      return { ...group, first };
    });
  });

  protected orderOf(at: number): number {
    return 3 + Math.min(at, LAST_ORDER);
  }
}

export const SCENE = CommentsSceneComponent;
