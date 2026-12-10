// One page of the design as the stage would show it in this window: the width and the
// least height of the window, the page's own field, the design's theme, drawn at rest
// by the same blocks the stage plays. The canvas and the stills of the pages list each
// hold one and scale it to the room they have.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type { ResolvedPage, ResolvedTheme } from '@orbit360/contract';
import { DesignStylesComponent } from '../../../../reports/design-view/design-styles.component';
import { DesignPageComponent } from '../../../../reports/design-view/page/design-page.component';
import {
  fieldNameOf,
  fieldVars,
  themeVars,
} from '../../../../reports/design-view/page/theme-vars';

@Component({
  selector: 'app-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [DesignPageComponent, DesignStylesComponent],
  styleUrls: [
    '../../../../reports/design-view/styles/document.scss',
    './sheet.scss',
  ],
  host: { class: 'nv-stage dv-doc bd-sheet', '[style]': 'vars()' },
  template: `
    <app-design-styles />
    <section
      class="dv-doc__page bd-sheet__page"
      [class.nv-scene--data]="page().align === 'TOP'"
      [attr.data-field]="field()"
      [style]="fieldVars()"
    >
      <app-design-page [page]="page()" />
    </section>
  `,
})
export class SheetComponent {
  readonly page = input.required<ResolvedPage>();
  readonly theme = input.required<ResolvedTheme>();

  protected readonly vars = computed(() => themeVars(this.theme()));
  protected readonly field = computed(() => fieldNameOf(this.page().field));
  protected readonly fieldVars = computed(() =>
    fieldVars(this.theme(), this.page().field),
  );
}
