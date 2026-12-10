// The one scene of Neue: a page of the report's resolved design, drawn from its blocks
// inside the stage's frame. A row that opens another page asks the stage for it. Its own
// entrances travel with it: the orbit of who responded and the ring of the pages.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
} from '@angular/core';
import { DESIGN_NAV } from '../../design-view/design-nav';
import { DesignPageComponent } from '../../design-view/page/design-page.component';
import type { NeueDeckEntry } from '../deck/deck.types';
import type { Kinds } from '../engine/engine.contract';
import { RING } from '../takeover/ring.kind';
import { NeueSceneComponent } from './neue-scene.component';
import { NEUE_NAV, type SceneSource } from './scene.contract';
import { ORBIT } from './orbit.kind';

@Component({
  selector: 'app-neue-design-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [DesignPageComponent, NeueSceneComponent],
  providers: [
    {
      provide: DESIGN_NAV,
      useFactory: () => {
        const nav = inject(NEUE_NAV);
        return { open: (page: string) => nav.goTo(page) };
      },
    },
  ],
  template: `
    <app-neue-scene [entry]="entry()">
      @if (page(); as shown) {
        <app-design-page [page]="shown" />
      }
    </app-neue-scene>
  `,
})
export class DesignPageSceneComponent {
  readonly source = input.required<SceneSource>();
  readonly entry = input.required<NeueDeckEntry>();
  /** Where the stage is in its arrival; the blocks read nothing of it. */
  readonly arrive = input<number | null>(null);

  protected readonly page = computed(
    () =>
      this.source().report.design.pages.find(
        ({ key }) => key === this.entry().key,
      ) ?? null,
  );
}

export const SCENE = DesignPageSceneComponent;
export const KINDS: Kinds = { orbit: ORBIT, ring: RING };
