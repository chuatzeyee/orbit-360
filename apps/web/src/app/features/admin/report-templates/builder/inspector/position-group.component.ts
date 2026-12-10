import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  BLOCK_STANDS,
  DESIGN_LIMITS,
  REPEAT_OVERS,
  type BlockStand,
  type DesignBlock,
  type RepeatOver,
} from '@orbit360/contract';
import { IconComponent } from '../../../../../shared/ui';
import { BuilderActions } from '../builder.actions';
import { BuilderStore } from '../builder.store';
import { settledBlock } from '../model/settle';
import { CONTROLS, type Option } from '../ui/controls';
import { PLACEMENTS, atColumn, placementOf } from '../canvas/grid-moves';
import { BUILDER, REPEATS } from '../words';
import {
  PLACEMENT_WORDS,
  PLACE_WORDS,
  STANDS,
  STAND_HINTS,
} from '../words-place';

const NONE = 'NONE';
const AUTO = 'AUTO';

/**
 * Where a block stands: its first column and its width on the twelve (or a
 * half or a third in one press), where it stands up and down, its place in
 * the order of reading, and the two things done to it as a whole.
 * Every move the pointer makes on the canvas is a control here.
 */
@Component({
  selector: 'app-position-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CONTROLS, IconComponent],
  template: `
    @let b = block();
    <section class="bgrp" aria-labelledby="pos-h">
      <h3 class="bgrp-h" id="pos-h">{{ words.position }}</h3>
      <div class="two">
        <app-b-number
          [label]="words.column"
          [value]="b.col"
          [min]="1"
          [max]="columns"
          (changed)="actions.placeBlock(b.id, atColumn(b, $event ?? b.col))"
        />
        <app-b-number
          [label]="words.span"
          [value]="b.span"
          [min]="1"
          [max]="columns"
          (changed)="actions.placeBlock(b.id, { col: b.col, span: $event ?? b.span })"
        />
      </div>
      <div class="places" role="group" [attr.aria-label]="place.place">
        @for (each of placements; track each.name) {
          <button
            type="button"
            class="pl"
            [attr.aria-label]="placementWords[each.name]"
            [title]="placementWords[each.name]"
            [attr.aria-pressed]="on() === each.name"
            (click)="actions.placeBlock(b.id, each.place)"
          >
            <span
              class="pl-bar"
              aria-hidden="true"
              [style.margin-left.%]="((each.place.col - 1) / columns) * 100"
              [style.width.%]="(each.place.span / columns) * 100"
            ></span>
          </button>
        }
      </div>
      <app-b-select
        [label]="place.stand"
        [options]="stands"
        [value]="b.stand ?? auto"
        [hint]="standHints[b.stand ?? auto]"
        (changed)="stand($event)"
      />
      @if (!pageRepeats()) {
        <app-b-select
          label="Repeat this block for"
          [options]="repeats"
          [value]="b.repeat ?? none"
          (changed)="repeat($event)"
        />
      }
      <div class="acts">
        <button
          type="button"
          class="btn secondary sm"
          [disabled]="first()"
          (click)="actions.orderBlock(b.id, -1)"
        >
          <app-icon name="move-up" [size]="16" />{{ words.earlier }}
        </button>
        <button
          type="button"
          class="btn secondary sm"
          [disabled]="last()"
          (click)="actions.orderBlock(b.id, 1)"
        >
          <app-icon name="move-down" [size]="16" />{{ words.later }}
        </button>
        <span class="gap"></span>
        <button
          type="button"
          class="icon-btn sm"
          [attr.aria-label]="words.duplicate + ' block'"
          [title]="words.duplicate"
          (click)="actions.duplicateBlock(b.id)"
        >
          <app-icon name="copy" [size]="18" />
        </button>
        <button
          type="button"
          class="icon-btn sm bin"
          [attr.aria-label]="words.remove + ' block'"
          [title]="words.remove"
          (click)="actions.removeBlock(b.id)"
        >
          <app-icon name="delete" [size]="18" />
        </button>
      </div>
    </section>
  `,
  styleUrl: './position-group.component.scss',
})
export class PositionGroupComponent {
  readonly block = input.required<DesignBlock>();

  protected readonly actions = inject(BuilderActions);
  private readonly store = inject(BuilderStore);

  protected readonly words = BUILDER;
  protected readonly columns = DESIGN_LIMITS.columns;
  protected readonly none = NONE;
  protected readonly auto = AUTO;
  protected readonly place = PLACE_WORDS;
  protected readonly placements = PLACEMENTS;
  protected readonly placementWords = PLACEMENT_WORDS;
  protected readonly standHints = STAND_HINTS;
  protected readonly atColumn = atColumn;
  protected readonly stands: readonly Option[] = [
    { value: AUTO, label: PLACE_WORDS.auto },
    ...BLOCK_STANDS.map((value) => ({ value, label: STANDS[value] })),
  ];
  /** The placement the block is on, for the control that shows it pressed. */
  protected readonly on = computed(() => placementOf(this.block()));
  protected readonly repeats: readonly Option[] = [
    { value: NONE, label: 'Not repeated' },
    ...REPEAT_OVERS.map((value) => ({ value, label: REPEATS[value] })),
  ];

  private readonly index = computed(
    () =>
      this.store.page()?.blocks.findIndex(({ id }) => id === this.block().id) ??
      -1,
  );
  protected readonly first = computed(() => this.index() <= 0);
  protected readonly last = computed(
    () => this.index() === (this.store.page()?.blocks.length ?? 0) - 1,
  );
  protected readonly pageRepeats = computed(
    () => (this.store.page()?.repeat ?? null) !== null,
  );

  /** Where the block stands up and down; left to the page, the field is taken out of the design. */
  protected stand(value: string): void {
    this.actions.changeBlock(this.block().id, (block) => {
      const { stand: _was, ...rest } = block;
      return (
        value === AUTO ? rest : { ...rest, stand: value as BlockStand }
      ) as DesignBlock;
    });
  }

  protected repeat(value: string): void {
    const repeat = value === NONE ? null : (value as RepeatOver);
    const pageRepeat = this.store.page()?.repeat?.over ?? null;
    this.actions.changeBlock(this.block().id, (block) =>
      settledBlock({ ...block, repeat }, pageRepeat, this.store.sections()),
    );
  }
}
