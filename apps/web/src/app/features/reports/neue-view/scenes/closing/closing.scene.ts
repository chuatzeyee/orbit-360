// The closing page: three things to do with the report, whose it was, the ring into
// which the strip's ticks come down, and the site's copyright line in one small line.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import { SiteSettingsStore } from '../../../../../core/site/site-settings.store';
import type { NeueDeckEntry } from '../../deck/deck.types';
import type { Kinds } from '../../engine/engine.contract';
import { NeueSceneComponent } from '../../scene/neue-scene.component';
import { NeueWordsComponent } from '../../scene/neue-words.component';
import { type SceneSource, titleIdOf } from '../../scene/scene.contract';
import { RING } from '../../takeover/ring.kind';
import { closingModel } from './closing.model';
import { CLOSING_WORDS } from './closing.words';

@Component({
  selector: 'app-neue-closing-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueSceneComponent, NeueWordsComponent],
  templateUrl: './closing.scene.html',
  styleUrl: './closing.scene.scss',
})
export class ClosingSceneComponent {
  readonly source = input.required<SceneSource>();
  readonly entry = input.required<NeueDeckEntry>();
  readonly arrive = input<number | null>(null);

  protected readonly words = CLOSING_WORDS;
  private readonly site = inject(SiteSettingsStore);
  protected readonly model = computed(() =>
    closingModel(
      this.source().report,
      this.source().deck,
      this.site.settings()?.copyrightLine ?? null,
    ),
  );
  protected readonly titleId = computed(() => titleIdOf(this.entry().key));
}

export const SCENE = ClosingSceneComponent;
export const KINDS: Kinds = { ring: RING };
