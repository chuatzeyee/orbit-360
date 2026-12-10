import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  FIGURE_TYPES as FIGURE_TYPE_LIST,
  HEADING_SIZES as HEADING_SIZE_LIST,
  SEPARATOR_STYLES as SEPARATOR_STYLE_LIST,
  SPACER_SIZES as SPACER_SIZE_LIST,
  TABLE_STYLES as TABLE_STYLE_LIST,
  WHO_RESPONDED_STYLES,
  type DesignBlock,
} from '@orbit360/contract';
import { SwitchComponent } from '../../../../../shared/ui';
import { BuilderActions } from '../builder.actions';
import { BuilderStore } from '../builder.store';
import { settledBlock } from '../model/settle';
import { CONTROLS, type Option, optionsOf } from '../ui/controls';
import {
  FIGURE_TYPES,
  HEADING_SIZES,
  SEPARATOR_STYLES,
  SPACER_SIZES,
  TABLE_STYLES,
  WHO_STYLES,
} from '../words';

const NO_BANDS = '';

/** The kinds of block that have a look of their own to choose. */
export const LOOK_KINDS: readonly DesignBlock['kind'][] = [
  'HEADING',
  'TABLE',
  'FIGURE',
  'SEPARATOR',
  'SPACER',
  'WHO_RESPONDED',
];

/**
 * How a block is drawn, where its kind has a choice: the size of a heading,
 * the style of a table, the type of a figure, the line of a separator. The
 * colours and faces are the theme's and the page's, never a block's.
 */
@Component({
  selector: 'app-block-look',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CONTROLS, SwitchComponent],
  template: `
    @let b = block();
    <section class="bgrp" aria-labelledby="look-h">
      <h3 class="bgrp-h" id="look-h">How it is drawn</h3>
      @switch (b.kind) {
        @case ('HEADING') {
          <app-b-select
            label="Size"
            [options]="headingSizes"
            [value]="b.size"
            (changed)="set({ size: $any($event) })"
          />
        }
        @case ('TABLE') {
          <app-b-select
            label="Style"
            [options]="tableStyles"
            [value]="b.style"
            (changed)="set({ style: $any($event) })"
          />
          <app-switch
            label="Column headers"
            [checked]="b.headers"
            (checkedChange)="set({ headers: $event })"
          />
          @if (bands().length > 1) {
            <app-b-select
              label="Bands beside the figures"
              [options]="bands()"
              [value]="b.bandSchemeKey ?? noBands"
              (changed)="set({ bandSchemeKey: $event === noBands ? null : $event })"
            />
          }
        }
        @case ('FIGURE') {
          <app-b-select
            label="Type"
            [options]="figureTypes"
            [value]="b.type"
            (changed)="set({ type: $any($event) })"
          />
          @if (bands().length > 1) {
            <app-b-select
              label="Bands beside the figures"
              [options]="bands()"
              [value]="b.bandSchemeKey ?? noBands"
              (changed)="set({ bandSchemeKey: $event === noBands ? null : $event })"
            />
          }
        }
        @case ('SEPARATOR') {
          <app-b-select
            label="Line"
            [options]="separatorStyles"
            [value]="b.style"
            (changed)="set({ style: $any($event) })"
          />
          <p class="note">Its weight is the theme’s.</p>
        }
        @case ('SPACER') {
          <app-b-select
            label="Size"
            [options]="spacerSizes"
            [value]="b.size"
            (changed)="set({ size: $any($event) })"
          />
        }
        @case ('WHO_RESPONDED') {
          <app-b-select
            label="Drawn as"
            [options]="whoStyles"
            [value]="b.style"
            (changed)="set({ style: $any($event) })"
          />
        }
      }
    </section>
  `,
  styleUrl: './plain-panel.scss',
})
export class BlockLookComponent {
  readonly block = input.required<DesignBlock>();

  private readonly actions = inject(BuilderActions);
  private readonly store = inject(BuilderStore);

  protected readonly noBands = NO_BANDS;
  protected readonly headingSizes = optionsOf(HEADING_SIZE_LIST, HEADING_SIZES);
  protected readonly tableStyles = optionsOf(TABLE_STYLE_LIST, TABLE_STYLES);
  protected readonly figureTypes = optionsOf(FIGURE_TYPE_LIST, FIGURE_TYPES);
  protected readonly separatorStyles = optionsOf(
    SEPARATOR_STYLE_LIST,
    SEPARATOR_STYLES,
  );
  protected readonly spacerSizes = optionsOf(SPACER_SIZE_LIST, SPACER_SIZES);
  protected readonly whoStyles = optionsOf(WHO_RESPONDED_STYLES, WHO_STYLES);
  /** No bands, then each band scheme of the design; offered only where it has one. */
  protected readonly bands = computed<readonly Option[]>(() => [
    { value: NO_BANDS, label: 'None' },
    ...(this.store.design()?.data.bandSchemes ?? []).map(({ key, name }) => ({
      value: key,
      label: name,
    })),
  ]);

  /** A change of the block's own settings; a figure's query is settled for its new type. */
  protected set(change: object): void {
    const pageRepeat = this.store.page()?.repeat?.over ?? null;
    this.actions.changeBlock(this.block().id, (block) =>
      settledBlock(
        { ...block, ...change } as DesignBlock,
        pageRepeat,
        this.store.sections(),
      ),
    );
  }
}
