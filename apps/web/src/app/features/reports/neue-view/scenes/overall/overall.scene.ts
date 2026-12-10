// The overall picture: the others' figure of the whole report, very large, the person's
// own beside it, and a row a section that opens that section's page.
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import { uniqueName } from '../../../../../shared/ui';
import type { NeueDeckEntry, NeuePageKey } from '../../deck/deck.types';
import { NeueBarComponent } from '../../scene/neue-bar.component';
import { NeueCountComponent } from '../../scene/neue-count.component';
import { NeuePairComponent } from '../../scene/neue-pair.component';
import { NeueSceneComponent } from '../../scene/neue-scene.component';
import { NeueWordsComponent } from '../../scene/neue-words.component';
import {
  NEUE_NAV,
  type SceneSource,
  titleIdOf,
} from '../../scene/scene.contract';
import { overallModel } from './overall.model';
import { OVERALL_WORDS } from './overall.words';

@Component({
  selector: 'app-neue-overall-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    NgTemplateOutlet,
    NeueBarComponent,
    NeueCountComponent,
    NeuePairComponent,
    NeueSceneComponent,
    NeueWordsComponent,
  ],
  templateUrl: './overall.scene.html',
  styleUrl: './overall.scene.scss',
})
export class OverallSceneComponent {
  readonly source = input.required<SceneSource>();
  readonly entry = input.required<NeueDeckEntry>();
  readonly arrive = input<number | null>(null);

  protected readonly words = OVERALL_WORDS;
  protected readonly model = computed(() =>
    overallModel(this.source().report, this.source().deck),
  );
  protected readonly titleId = computed(() => titleIdOf(this.entry().key));
  protected readonly sectionsId = uniqueName('nv-overall-sections');

  private readonly nav = inject(NEUE_NAV);

  /** The stagger order of a row: the rows follow the figure, and a long list shares its last orders. */
  protected orderOf(at: number): number {
    return 4 + Math.min(at, 8);
  }

  protected open(key: NeuePageKey | null): void {
    if (key !== null) {
      this.nav.goTo(key);
    }
  }
}

export const SCENE = OverallSceneComponent;
