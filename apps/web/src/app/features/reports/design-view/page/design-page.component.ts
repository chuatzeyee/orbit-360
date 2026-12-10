// One page of a resolved design: its blocks on the twelve columns, in stacks side by
// side where they share no column (page-layout.ts). It draws the page and nothing
// round it: the stage's frame, the document's section and the sheet of paper each hold
// one. Each block's frame carries what the engine reads of its entrance (the step, the
// delay, the duration); the block itself writes the kinds of its parts.
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  input,
} from '@angular/core';
import type { DesignBlockView, ResolvedPage } from '@orbit360/contract';
import { BlockHostComponent } from '../blocks/block-host.component';
import { titleIdOf } from '../design-nav';
import { type LayoutNode, type Stack, footOf, layoutOf } from './page-layout';

/** A figure or a key this narrow or narrower that ends on the last column is set against the right edge. */
const EDGE_SPAN_MOST = 4;
const COLUMNS = 12;

@Component({
  selector: 'app-design-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [BlockHostComponent, NgTemplateOutlet],
  host: { class: 'dv-page-host' },
  template: `
    <div class="nv-wrap dv-page" [attr.data-align]="page().align">
      <ng-container
        *ngTemplateOutlet="stack; context: { $implicit: layout() }"
      />
    </div>
    <ng-template #stack let-held>
      @for (node of nodesOf(held); track $index; let n = $index) {
        @if (node.kind === 'block') {
          @let view = node.view;
          <div
            class="dv-b"
            [attr.data-b]="view.id"
            [attr.data-kind]="view.kind"
            [attr.data-level]="view.kind === 'HEADING' ? view.level : null"
            [attr.data-edge]="edgeOf(view)"
            [attr.data-foot]="held === layout() && n === foot() ? '' : null"
            [attr.data-o]="view.motion.order"
            [attr.data-delay]="view.motion.delayMs || null"
            [attr.data-dur]="view.motion.durationMs"
            [style.--dv-c]="view.col - held.col + 1"
            [style.--dv-s]="view.span"
          >
            <app-dv-block
              [view]="view"
              [titleId]="view.id === titleBlock() ? titleId() : null"
            />
          </div>
        } @else {
          <div
            class="dv-split"
            [attr.data-foot]="held === layout() && n === foot() ? '' : null"
          >
            @for (inner of node.stacks; track inner.col) {
              <div
                class="dv-stack"
                [attr.data-align]="inner.align"
                [style.--dv-c]="inner.col - held.col + 1"
                [style.--dv-s]="inner.span"
                [style.--dv-n]="inner.span"
              >
                <ng-container
                  *ngTemplateOutlet="stack; context: { $implicit: inner }"
                />
              </div>
            }
          </div>
        }
      }
    </ng-template>
  `,
})
export class DesignPageComponent {
  readonly page = input.required<ResolvedPage>();

  protected readonly layout = computed(() => layoutOf(this.page().blocks));
  /** The node from which the page's blocks are pinned to its foot; `null` for none. */
  protected readonly foot = computed(() => footOf(this.layout()));
  protected readonly titleId = computed(() => titleIdOf(this.page().key));

  /** The id of the page's own title: its first heading that is a title. */
  protected readonly titleBlock = computed(
    () =>
      this.page().blocks.find(
        (block) => block.kind === 'HEADING' && block.level === 'TITLE',
      )?.id ?? null,
  );

  /** The nodes of a stack, typed for the template that draws itself. */
  protected nodesOf(stack: Stack): readonly LayoutNode[] {
    return stack.nodes;
  }

  protected edgeOf({ kind, col, span }: DesignBlockView): 'end' | null {
    return (kind === 'BIG_NUMBER' || kind === 'KEY') &&
      span <= EDGE_SPAN_MOST &&
      col > 1 &&
      col + span - 1 === COLUMNS
      ? 'end'
      : null;
  }
}
