import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import type {
  DefinitionProblem,
  ReportBlock,
  ReportBlockKind,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import { IconComponent } from '../../../../shared/ui';
import { MoveButtonsComponent } from '../../surveys/interim/move-buttons.component';
import { BLOCK_NAMES, BLOCK_PURPOSES, problemsWords } from '../words';
import {
  type Move,
  addBlock,
  canMove,
  isRemovable,
  moveBlock,
  removeBlock,
} from './definition-edits';
import { addableKinds } from './offer';
import { problemsAt } from './problems';

/**
 * The block to keep open once the block at `removed` is gone, of `count` left: the
 * same block where one above it went, the one now in its place where it went itself,
 * never the head and never the last block.
 */
export function openAfterRemoval(
  selected: number,
  removed: number,
  count: number,
): number {
  const same = removed < selected ? selected - 1 : selected;
  return Math.max(1, Math.min(same, count - 2));
}

/**
 * The template's blocks, in order: each opens its settings;
 * each that may move has "Move up" and "Move down", which work from the keyboard and
 * say the new position politely; each that may be removed has "Remove". The head,
 * *Who responded* and the account of anonymity offer no control the rules forbid. Below, a list of the kinds that may be added (only those agreed and
 * built) and the button that adds one just before the account of anonymity.
 */
@Component({
  selector: 'app-block-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, MoveButtonsComponent],
  template: `
    <ol
      class="blocks"
      role="list"
      aria-label="Blocks, in the order the report shows them"
    >
      @for (block of definition().blocks; track block) {
        <li
          class="block"
          [class.selected]="$index === selected()"
          [class.has-problem]="countAt($index) > 0"
        >
          <button
            type="button"
            class="block-open"
            [attr.aria-current]="$index === selected() ? 'true' : null"
            [attr.data-path]="'blocks.' + $index"
            (click)="selected.set($index)"
          >
            <span class="block-no">{{ $index + 1 }}</span>
            <span class="block-name">
              <span class="block-title">{{ titleOf(block) }}</span>
              @if (titleOf(block) !== names[block.kind]) {
                <span class="block-kind">{{ names[block.kind] }}</span>
              }
            </span>
            @if (countAt($index) > 0) {
              <span class="pill t-rose problem"
                ><app-icon name="warning" [size]="14" />{{
                  problemsWords(countAt($index))
                }}</span
              >
            }
          </button>
          @if (!readOnly()) {
            <span class="block-acts">
              @if (movable($index)) {
                <app-move-buttons
                  [name]="titleOf(block)"
                  [said]="titleOf(block)"
                  [position]="$index"
                  [count]="movableCount()"
                  (moved)="move($index, $event)"
                />
              }
              @if (removable(block)) {
                <button
                  type="button"
                  class="icon-btn sm bordered"
                  [attr.aria-label]="'Remove, ' + titleOf(block)"
                  title="Remove"
                  (click)="remove($index)"
                >
                  <app-icon name="delete" [size]="16" />
                </button>
              }
            </span>
          }
        </li>
      }
    </ol>
    <span class="vh" role="status">{{ announced() }}</span>

    @if (kinds().length > 0 && !readOnly()) {
      <div class="adder">
        <label class="field-label" for="add-kind">Add a block</label>
        <div class="adder-row">
          <select
            id="add-kind"
            class="input"
            name="add-kind"
            [value]="kind()"
            (change)="choose($event)"
          >
            @for (k of kinds(); track k) {
              <option [value]="k">{{ names[k] }}</option>
            }
          </select>
          <button type="button" class="btn secondary add" (click)="add()">
            <app-icon name="add" [size]="18" />Add block
          </button>
        </div>
        <p class="field-hint">{{ purposes[kind()] }}</p>
      </div>
    }
  `,
  styleUrl: './block-list.component.scss',
})
export class BlockListComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly definition = input.required<ReportTemplateDefinition>();
  readonly problems = input<readonly DefinitionProblem[]>([]);
  /** Shown only: blocks can be opened, but nothing moved, removed or added. */
  readonly readOnly = input(false);
  /** The block whose settings are open. */
  readonly selected = model(1);
  readonly changed = output<ReportTemplateDefinition>();

  protected readonly names = BLOCK_NAMES;
  protected readonly purposes = BLOCK_PURPOSES;
  protected readonly problemsWords = problemsWords;
  protected readonly announced = signal('');
  protected readonly kinds = computed(() => addableKinds(this.definition()));
  private readonly picked = signal<ReportBlockKind | null>(null);
  protected readonly kind = computed<ReportBlockKind>(() => {
    const picked = this.picked();
    const kinds = this.kinds();
    return picked && kinds.includes(picked) ? picked : kinds[0];
  });
  /** The blocks that may move: all but the first and the last. */
  protected readonly movableCount = computed(
    () => this.definition().blocks.length - 2,
  );

  protected titleOf(block: ReportBlock): string {
    return 'title' in block ? block.title : BLOCK_NAMES[block.kind];
  }

  protected countAt(index: number): number {
    return problemsAt(this.problems(), `blocks.${index}`).length;
  }

  protected movable(index: number): boolean {
    const d = this.definition();
    return canMove(d, index, -1) || canMove(d, index, 1);
  }

  protected removable(block: ReportBlock): boolean {
    return isRemovable(block);
  }

  protected move(index: number, by: Move): void {
    this.changed.emit(moveBlock(this.definition(), index, by));
    if (this.selected() === index) this.selected.set(index + by);
  }

  protected remove(index: number): void {
    const before = this.definition();
    const title = this.titleOf(before.blocks[index]);
    const after = removeBlock(before, index);
    this.changed.emit(after);
    this.announced.set(`${title} removed.`);
    this.selected.set(
      openAfterRemoval(this.selected(), index, after.blocks.length),
    );
    this.focusOpenerAt(Math.min(index, after.blocks.length - 1));
  }

  /** Focus to the block now at a place, once it is drawn, so a removal never sends it to the top of the page. */
  private focusOpenerAt(index: number): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLButtonElement>(
            `.block-open[data-path="blocks.${index}"]`,
          )
          ?.focus(),
      { injector: this.injector },
    );
  }

  protected choose(event: Event): void {
    this.picked.set(
      (event.target as HTMLSelectElement).value as ReportBlockKind,
    );
  }

  protected add(): void {
    const kind = this.kind();
    const next = addBlock(this.definition(), kind);
    this.changed.emit(next);
    this.announced.set(`${BLOCK_NAMES[kind]} added before the last block.`);
    this.selected.set(next.blocks.length - 2);
  }
}
