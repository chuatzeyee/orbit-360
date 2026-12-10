// The style sheets every drawing of a design shares: the stage's tokens and base, the
// kit, the page's grid and the blocks. The stage, the document and paper each hold one
// of these, so the sheets are in the page for as long as any of them is, and are loaded
// once however many there are.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';

@Component({
  selector: 'app-design-styles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: '',
  host: { hidden: '' },
  styleUrls: [
    './styles/stage-tokens.scss',
    './styles/base.scss',
    './styles/kit.scss',
    './styles/kit-data.scss',
    './styles/kit-narrow.scss',
    './styles/page.scss',
    './styles/blocks-text.scss',
    './styles/blocks-data.scss',
    './styles/blocks-figure.scss',
    './styles/blocks-people.scss',
  ],
})
export class DesignStylesComponent {}
