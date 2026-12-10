// The frame of every scene: the section the stage stacks and the engine moves, its
// window, its field and its scroller, with the template's copyright line, where it has
// one, last inside the page.
// What the engine and the stage tokens read from a scene is written here and nowhere
// else, from the scene's entry in the deck.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import type { NeueDeckEntry } from '../deck/deck.types';
import { NEUE_NAV, titleIdOf } from './scene.contract';

@Component({
  selector: 'app-neue-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <section
      [class]="classes()"
      [attr.data-key]="entry().key"
      [attr.data-field]="entry().field"
      [attr.data-enter]="entry().enter"
      [attr.data-auto]="entry().auto ? '' : null"
      [attr.aria-labelledby]="titleId()"
    >
      <div class="nv-scene__in">
        <div class="nv-scene__field" aria-hidden="true"></div>
        <div class="nv-scene__body">
          <ng-content />
          @if (copyright(); as line) {
            <p class="nv-copy nv-copy--inline" data-in="fade" data-o="8">
              {{ line }}
            </p>
          }
        </div>
      </div>
    </section>
  `,
})
export class NeueSceneComponent {
  readonly entry = input.required<NeueDeckEntry>();

  protected readonly copyright = inject(NEUE_NAV).copyright;

  /** The scene, where its title sits, its page, and the module whose sheet styles it. */
  protected readonly classes = computed(() => {
    const { placement, key, module } = this.entry();
    return `nv-scene nv-scene--${placement} nv-scene--${key} nv-m-${module}`;
  });

  protected readonly titleId = computed(() => titleIdOf(this.entry().key));
}
