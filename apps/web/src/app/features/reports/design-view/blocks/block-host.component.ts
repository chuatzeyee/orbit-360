// The switch from a block's view to the component that draws it. One component a kind;
// nothing else in the product draws a block of a design.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  input,
} from '@angular/core';
import type { DesignBlockView } from '@orbit360/contract';
import { BigNumberBlockComponent } from './big-number.block';
import { CommentsBlockComponent } from './comments.block';
import { FigureBlockComponent } from './figure.block';
import { HeadingBlockComponent } from './heading.block';
import { MarkBlockComponent } from './mark.block';
import { AnonymityBlockComponent, KeyBlockComponent } from './people.blocks';
import {
  CopyrightBlockComponent,
  FactsBlockComponent,
  PageNumberBlockComponent,
  SeparatorBlockComponent,
  SpacerBlockComponent,
  StatementBlockComponent,
} from './plain.blocks';
import { RichTextBlockComponent } from './rich-text.block';
import { TableBlockComponent } from './table.block';
import { WhoRespondedBlockComponent } from './who-responded.block';

@Component({
  selector: 'app-dv-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    AnonymityBlockComponent,
    BigNumberBlockComponent,
    CommentsBlockComponent,
    CopyrightBlockComponent,
    FactsBlockComponent,
    FigureBlockComponent,
    HeadingBlockComponent,
    KeyBlockComponent,
    MarkBlockComponent,
    PageNumberBlockComponent,
    RichTextBlockComponent,
    SeparatorBlockComponent,
    SpacerBlockComponent,
    StatementBlockComponent,
    TableBlockComponent,
    WhoRespondedBlockComponent,
  ],
  host: { class: 'dv-block' },
  template: `
    @let shown = view();
    @switch (shown.kind) {
      @case ('HEADING') {
        <app-dv-heading [view]="shown" [titleId]="titleId()" />
      }
      @case ('RICH_TEXT') {
        <app-dv-rich-text [view]="shown" />
      }
      @case ('TABLE') {
        <app-dv-table [view]="shown" />
      }
      @case ('FIGURE') {
        <app-dv-figure [view]="shown" />
      }
      @case ('BIG_NUMBER') {
        <app-dv-big-number [view]="shown" />
      }
      @case ('SEPARATOR') {
        <app-dv-separator [view]="shown" />
      }
      @case ('SPACER') {
        <app-dv-spacer [view]="shown" />
      }
      @case ('COMMENTS') {
        <app-dv-comments [view]="shown" />
      }
      @case ('WHO_RESPONDED') {
        <app-dv-who-responded [view]="shown" />
      }
      @case ('ANONYMITY') {
        <app-dv-anonymity [view]="shown" />
      }
      @case ('PAGE_NUMBER') {
        <app-dv-page-number [view]="shown" />
      }
      @case ('COPYRIGHT') {
        <app-dv-copyright [view]="shown" />
      }
      @case ('FACTS') {
        <app-dv-facts [view]="shown" />
      }
      @case ('KEY') {
        <app-dv-key [view]="shown" />
      }
      @case ('MARK') {
        <app-dv-mark [view]="shown" />
      }
      @case ('STATEMENT') {
        <app-dv-statement [view]="shown" />
      }
    }
  `,
})
export class BlockHostComponent {
  readonly view = input.required<DesignBlockView>();
  /** The id the page's own title takes; `null` where this block is not it. */
  readonly titleId = input<string | null>(null);
}
