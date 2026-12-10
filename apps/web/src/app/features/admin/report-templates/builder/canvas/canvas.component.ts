import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { DesignBlock, ResolvedPage } from '@orbit360/contract';
import { NEUE_ENGINE } from '../../../../reports/neue-view/engine/engine.token';
import type { NeueEngine } from '../../../../reports/neue-view/engine/engine.contract';
import { KINDS } from '../../../../reports/neue-view/scene/design-page.scene';
import { IconComponent } from '../../../../../shared/ui';
import { BuilderActions } from '../builder.actions';
import { BuilderStore } from '../builder.store';
import { BLOCK_KINDS, BUILDER } from '../words';
import { nameOf } from './block-names';
import { type CanvasAction, actionOf } from './canvas-keys';
import {
  type Place,
  indexAtY,
  movedBy,
  resizedBy,
  resizedFromStart,
} from './grid-moves';
import { type Box, boxesOf, isOf, tagInside } from './measure';
import { SheetComponent } from './sheet.component';
import { CanvasView, firstBelow, foldOf, scaleOf, screensOf } from './canvas-view';
import { PLACE_WORDS } from '../words-place';

type DragMode = 'MOVE' | 'START' | 'END';

interface Drag {
  readonly id: string;
  readonly mode: DragMode;
  readonly pointer: number;
  readonly x: number;
  readonly y: number;
  readonly origin: Place;
  /** The width of one column as drawn. */
  readonly column: number;
  /** The middle of every other block as drawn when the drag began, down the window. */
  readonly middles: readonly number[];
  /** Gathers the whole drag into one step of the history. */
  readonly key: string;
}

/** Room left round the frame, on each side. */
const PAD = 28;
/** How far a block is dragged up or down before it changes its place in the order. */
const REORDER_AFTER = 18;

/**
 * The canvas: the page chosen, drawn by the report's own blocks from the
 * results in hand, at the size of this window's stage and scaled to fit.
 * Over each block lies a control that chooses it; a chosen block is moved
 * and resized by dragging or by the keys, snapping to the twelve columns.
 * The canvas is a list of blocks to assistive technology, each named by its
 * kind, what it says and where it stands.
 */
@Component({
  selector: 'app-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, SheetComponent],
  templateUrl: './canvas.component.html',
  styleUrl: './canvas.component.scss',
  host: { '(window:resize)': 'resized()' },
})
export class CanvasComponent {
  /** Asks for the list of blocks to add. */
  readonly add = output<void>();
  /** Asks for results to draw with. */
  readonly chooseResults = output<void>();

  protected readonly store = inject(BuilderStore);
  private readonly actions = inject(BuilderActions);
  private readonly makeEngine = inject(NEUE_ENGINE);
  protected readonly view = inject(CanvasView);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);

  protected readonly words = BUILDER;
  protected readonly kinds = BLOCK_KINDS;
  protected readonly nameOf = nameOf;
  protected readonly place = PLACE_WORDS;
  protected readonly tagInside = tagInside;

  private readonly area = viewChild.required<ElementRef<HTMLElement>>('area');
  private readonly sizer = viewChild<ElementRef<HTMLElement>>('sizer');
  private readonly sheet = viewChild(SheetComponent, { read: ElementRef });

  private readonly window = signal({ w: innerWidth, h: innerHeight });
  private readonly room = signal(0);
  /** The height of the sheet as it is laid out, before it is scaled. */
  private readonly sheetHeight = signal(innerHeight);
  protected readonly boxes = signal<readonly Box[]>([]);
  /** The twelve columns as drawn, for the guides. */
  protected readonly grid = signal<{ left: number; width: number } | null>(
    null,
  );
  protected readonly dragging = signal(false);
  private drag: Drag | null = null;
  private serial = 0;
  private engine: NeueEngine | null = null;

  /** The first page the results give for the design's page; `null` where they leave it out. */
  protected readonly shown = computed<ResolvedPage | null>(() => {
    const id = this.store.page()?.id;
    return (
      this.store.resolved()?.pages.find((page) => page.pageId === id) ?? null
    );
  });
  protected readonly theme = computed(
    () => this.store.resolved()?.theme ?? null,
  );
  /** The scale at which the whole width of the page is in sight. */
  private readonly fit = computed(() => {
    const room = this.room() - 2 * PAD;
    return room <= 0 ? 0.5 : Math.min(1, room / this.window().w);
  });
  protected readonly scale = computed(() =>
    scaleOf(this.view.zoom(), this.fit()),
  );
  /** Where one screen of the stage ends on the page, in the sheet's own pixels. */
  private readonly fold = computed(() => foldOf(this.window().h));
  /** The fold as drawn; `null` where the page fits one screen. */
  protected readonly foldAt = computed(() =>
    this.view.screens() === null ? null : Math.round(this.fold() * this.scale()),
  );
  /** The block a split would begin at: the first from which everything begins below the fold. */
  protected readonly splitAt = computed(() => {
    const fold = this.foldAt();
    return fold === null || this.store.readOnly()
      ? null
      : firstBelow(
          this.blocks().map(({ id }) => id),
          this.boxes(),
          fold,
        );
  });
  protected readonly frameWidth = computed(
    () => this.window().w * this.scale(),
  );
  protected readonly frameHeight = computed(
    () => this.sheetHeight() * this.scale(),
  );
  protected readonly blocks = computed(() => this.store.page()?.blocks ?? []);
  /** The blocks of the page the results give nothing to draw for. */
  protected readonly notDrawn = computed(() => {
    const drawn = new Set(this.boxes().map(({ id }) => id));
    return this.shown() === null
      ? []
      : this.blocks().filter(({ id }) => !drawn.has(id));
  });
  protected readonly selected = computed(() => this.store.block()?.id ?? null);

  constructor() {
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => this.measure());
    inject(DestroyRef).onDestroy(() => observer?.disconnect());

    // After every drawing of the page: where each block now stands.
    afterRenderEffect(() => {
      this.shown();
      this.blocks();
      this.scale();
      this.theme();
      const sheet = this.sheet()?.nativeElement;
      const area = this.area().nativeElement;
      untracked(() => {
        observer?.disconnect();
        observer?.observe(area);
        if (sheet) observer?.observe(sheet);
        this.measure();
      });
    });

    effect(() => {
      const ask = this.store.replay();
      if (ask) untracked(() => this.playEntrance(ask.blockId));
    });

    effect(() => this.view.fit.set(this.fit()));

    // After an action that took the focus away (a block removed by a key): on the block chosen in its place.
    afterRenderEffect(() => {
      const ask = this.store.focusOn();
      if (!ask || ask.name) return;
      const root = this.host.nativeElement;
      const target =
        ask.blockId === null
          ? root.querySelector<HTMLElement>('.blank .btn')
          : root.querySelector<HTMLElement>(`[data-block="${ask.blockId}"]`);
      if (target) {
        target.focus();
        untracked(() => this.store.focusOn.set(null));
      }
    });
  }

  protected resized(): void {
    this.window.set({ w: innerWidth, h: innerHeight });
  }

  protected boxOf(id: string): Box | null {
    return this.boxes().find((box) => box.id === id) ?? null;
  }

  protected choose(block: DesignBlock): void {
    this.store.selectBlock(block.id);
  }

  /** A press on the page where no block is: nothing is chosen, and the page's own settings show. */
  protected letGo(event: Event): void {
    if (event.target === event.currentTarget) this.store.selectBlock(null);
  }

  protected key(event: KeyboardEvent, block: DesignBlock): void {
    if (event.target !== event.currentTarget) return;
    const action = actionOf(event);
    if (!action) return;
    event.preventDefault();
    this.store.selectBlock(block.id);
    this.act(action, block.id);
  }

  private act(action: CanvasAction, id: string): void {
    if (this.store.readOnly() && action.kind !== 'DESELECT') return;
    switch (action.kind) {
      case 'MOVE':
        return this.actions.moveBlock(id, action.by);
      case 'RESIZE':
        return this.actions.resizeBlock(id, action.by);
      case 'ORDER':
        return this.actions.orderBlock(id, action.by);
      case 'REMOVE':
        return this.actions.removeBlock(id);
      case 'DUPLICATE':
        return this.actions.duplicateBlock(id);
      case 'DESELECT':
        return this.store.selectBlock(null);
      case 'ADD':
        return this.add.emit();
    }
  }

  protected splitHere(blockId: string): void {
    this.actions.splitPageAt(blockId);
  }

  // ─── The pointer ──────────────────────────────────────────────────────────

  protected down(event: PointerEvent, block: DesignBlock, mode: DragMode): void {
    if (event.button !== 0) return;
    this.store.selectBlock(block.id);
    const grid = this.grid();
    if (this.store.readOnly() || !grid) return;
    event.stopPropagation();
    const top = this.sizer()?.nativeElement.getBoundingClientRect().top ?? 0;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.drag = {
      id: block.id,
      mode,
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      origin: { col: block.col, span: block.span },
      column: grid.width / 12,
      middles: this.boxes()
        .filter(({ id }) => id !== block.id)
        .map((box) => top + box.top + box.height / 2)
        .sort((a, b) => a - b),
      key: `drag.${(this.serial += 1)}`,
    };
  }

  protected move(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointer || drag.column <= 0) return;
    const columns = Math.round((event.clientX - drag.x) / drag.column);
    const place =
      drag.mode === 'MOVE'
        ? movedBy(drag.origin, columns)
        : drag.mode === 'END'
          ? resizedBy(drag.origin, columns)
          : resizedFromStart(drag.origin, columns);
    if (columns !== 0 || this.dragging()) {
      this.dragging.set(true);
      this.actions.placeBlock(drag.id, place, drag.key);
    }
    if (
      drag.mode === 'MOVE' &&
      Math.abs(event.clientY - drag.y) > REORDER_AFTER
    ) {
      this.dragging.set(true);
      this.actions.orderBlockTo(
        drag.id,
        indexAtY(drag.middles, event.clientY),
        drag.key,
      );
    }
  }

  protected up(event: PointerEvent): void {
    if (this.drag && event.pointerId === this.drag.pointer) {
      this.drag = null;
      this.dragging.set(false);
    }
  }

  // ─── What is drawn where ──────────────────────────────────────────────────

  /** Reads where each block of the page is drawn, and the size of the sheet. */
  private measure(): void {
    this.room.set(this.area().nativeElement.clientWidth);
    const sheet: HTMLElement | undefined = this.sheet()?.nativeElement;
    const sizer = this.sizer()?.nativeElement;
    if (!sheet || !sizer) {
      this.setBoxes([]);
      this.grid.set(null);
      this.view.screens.set(null);
      return;
    }
    this.sheetHeight.set(Math.max(sheet.offsetHeight, this.fold()));
    this.view.screens.set(screensOf(sheet.offsetHeight, this.fold()));
    const origin = sizer.getBoundingClientRect();
    this.setBoxes(
      boxesOf(
        sheet,
        origin,
        this.blocks().map(({ id }) => id),
      ),
    );
    const page = sheet.querySelector<HTMLElement>('.dv-page');
    const rect = page?.getBoundingClientRect();
    const grid = rect
      ? { left: Math.round(rect.left - origin.left), width: rect.width }
      : null;
    if (JSON.stringify(grid) !== JSON.stringify(this.grid())) {
      this.grid.set(grid);
    }
  }

  private setBoxes(boxes: readonly Box[]): void {
    if (JSON.stringify(boxes) !== JSON.stringify(this.boxes())) {
      this.boxes.set(boxes);
    }
  }

  /** Plays the entrance of a block, or of the whole page, with the stage's own engine. */
  private playEntrance(blockId: string | null): void {
    const sheet: HTMLElement | undefined = this.sheet()?.nativeElement;
    if (!sheet) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.store.say(PLACE_WORDS.motionOff);
      return;
    }
    // Once the change that asked for it has been drawn.
    requestAnimationFrame(() => {
      const pace = this.theme()?.pace ?? 1;
      this.engine?.finish();
      this.engine = this.makeEngine(sheet, () => null, pace);
      const targets =
        blockId === null
          ? [sheet]
          : Array.from(sheet.querySelectorAll<HTMLElement>('[data-b]')).filter(
              (el) => isOf(el.dataset['b'] ?? '', blockId),
            );
      targets.forEach((el) => this.engine?.enter(el, { kinds: KINDS }));
    });
  }
}
