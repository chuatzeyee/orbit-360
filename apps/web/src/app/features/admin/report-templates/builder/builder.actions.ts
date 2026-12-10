import { Injectable, inject } from '@angular/core';
import type {
  DesignBlock,
  DesignPage,
  DesignTheme,
  ReportDesign,
  RepeatOver,
  StoredDesignBlockKind,
} from '@orbit360/contract';
import { BuilderStore } from './builder.store';
import {
  type Place,
  movedBy,
  placeWords,
  resizedBy,
  samePlace,
} from './canvas/grid-moves';
import {
  addBlock,
  blockOf,
  changeBlock,
  duplicateBlock,
  moveBlock,
  moveBlockTo,
  placeBlock,
  removeBlock,
} from './model/block-edits';
import {
  addPage,
  changePage,
  duplicatePage,
  movePage,
  removePage,
  splitPage,
} from './model/page-edits';
import type { QueryPlace } from './model/query-choices';
import { BLOCK_KINDS } from './words';
import { PLACE_WORDS } from './words-place';

/**
 * Everything the builder can do to a design, each as one call. The pointer,
 * the keyboard and the controls of the inspector all come here, so no action
 * needs a drag or a chord, and each says what it did to assistive technology.
 */
@Injectable()
export class BuilderActions {
  private readonly store = inject(BuilderStore);

  private get design(): ReportDesign | null {
    return this.store.readOnly() ? null : this.store.design();
  }

  private nameOf(id: string): string {
    const design = this.store.design();
    const block = design ? blockOf(design, this.store.pageIndex(), id) : null;
    return block ? BLOCK_KINDS[block.kind] : 'Block';
  }

  // ─── Blocks ───────────────────────────────────────────────────────────────

  /** A new block after the one chosen, or at the end of the page; it becomes the chosen one. */
  addBlock(kind: StoredDesignBlockKind): void {
    const design = this.design;
    if (!design) return;
    const page = this.store.pageIndex();
    const added = addBlock(design, page, kind, this.store.block()?.id ?? null);
    if (added.id === null) {
      this.store.said.set('This page has no room for another block');
      return;
    }
    this.store.edit(() => added.design);
    this.store.select(page, added.id);
    // A new block opens on what it says, or on its query where it says nothing of its own.
    this.store.tab.set('CONTENT');
    this.store.said.set(`${BLOCK_KINDS[kind]} added`);
  }

  duplicateBlock(id: string): void {
    const design = this.design;
    if (!design) return;
    const page = this.store.pageIndex();
    const added = duplicateBlock(design, page, id);
    if (added.id === null) return;
    this.store.edit(() => added.design);
    this.store.select(page, added.id);
    this.store.said.set(`${this.nameOf(added.id)} duplicated`);
  }

  /** A block taken out. The block after it is chosen in its place, or the one before; an empty page keeps none. */
  removeBlock(id: string): void {
    if (!this.design) return;
    const name = this.nameOf(id);
    const page = this.store.pageIndex();
    const blocks = this.store.page()?.blocks ?? [];
    const at = blocks.findIndex((block) => block.id === id);
    const next = blocks[at + 1]?.id ?? blocks[at - 1]?.id ?? null;
    this.store.edit((design) => removeBlock(design, page, id));
    this.store.select(page, next);
    this.store.focusOn.set({ blockId: next, turn: Date.now() });
    this.store.said.set(`${name} removed`);
  }

  /** Earlier (-1) or later (+1) in the order of reading. */
  orderBlock(id: string, by: -1 | 1): void {
    const page = this.store.pageIndex();
    const before = this.store.design();
    this.store.edit((design) => moveBlock(design, page, id, by));
    if (this.store.design() !== before) {
      this.store.said.set(
        `${this.nameOf(id)} moved ${by < 0 ? 'earlier' : 'later'}`,
      );
    }
  }

  /** Put at a place in the order, as a drag does; `key` gathers one drag into one step. */
  orderBlockTo(id: string, index: number, key?: string): void {
    const page = this.store.pageIndex();
    this.store.edit((design) => moveBlockTo(design, page, id, index), key);
  }

  moveBlock(id: string, by: number): void {
    const block = this.store.block();
    if (block?.id !== id) return;
    const to = movedBy(block, by);
    if (samePlace(to, block)) {
      // Nothing moved: say why, so that a key that does nothing is never silent.
      this.store.say(
        block.span === 12
          ? PLACE_WORDS.narrowFirst
          : `${this.nameOf(id)} is at the edge of the page`,
      );
      return;
    }
    this.placeBlock(id, to);
  }

  resizeBlock(id: string, by: number): void {
    const block = this.store.block();
    if (block?.id === id) this.placeBlock(id, resizedBy(block, by));
  }

  placeBlock(id: string, place: Place, key?: string): void {
    const page = this.store.pageIndex();
    const before = this.store.design();
    this.store.edit((design) => placeBlock(design, page, id, place), key);
    const block = this.store.block();
    if (this.store.design() !== before && block?.id === id) {
      this.store.said.set(`${this.nameOf(id)}, ${placeWords(block)}`);
    }
  }

  /** One block changed. With a key, typing in one field is one step of the history. */
  changeBlock(
    id: string,
    change: (block: DesignBlock) => DesignBlock,
    key?: string,
  ): void {
    const page = this.store.pageIndex();
    this.store.edit(
      (design) => changeBlock(design, page, id, change),
      key === undefined ? undefined : `block.${id}.${key}`,
    );
  }

  // ─── Pages ────────────────────────────────────────────────────────────────

  addPage(): void {
    const design = this.design;
    if (!design) return;
    const added = addPage(design, this.store.pageIndex());
    if (added.index === null) {
      this.store.said.set('A design holds no more pages than it has');
      return;
    }
    this.store.edit(() => added.design);
    this.store.select(added.index);
    // A new page opens on its own settings, its name ready to be typed over.
    this.store.tab.set('PAGE');
    this.store.focusOn.set({ blockId: null, turn: Date.now(), name: true });
    this.store.said.set(`Page ${added.index + 1} added`);
  }

  /** The page on the canvas split at a block: that block and all after it go to a new page straight after. */
  splitPageAt(blockId: string): void {
    const design = this.design;
    if (!design) return;
    const split = splitPage(design, this.store.pageIndex(), blockId);
    if (split.index === null) return;
    this.store.edit(() => split.design);
    this.store.select(split.index);
    this.store.said.set(PLACE_WORDS.splitDone);
  }

  duplicatePage(index: number): void {
    const design = this.design;
    if (!design) return;
    const added = duplicatePage(design, index);
    if (added.index === null) return;
    this.store.edit(() => added.design);
    this.store.select(added.index);
    this.store.said.set(`Page duplicated as page ${added.index + 1}`);
  }

  removePage(index: number): void {
    if (!this.design) return;
    const before = this.store.design();
    this.store.edit((design) => removePage(design, index));
    if (this.store.design() !== before) {
      this.store.select(Math.max(0, index - 1));
      this.store.said.set('Page deleted');
    }
  }

  /** A page moved in the order; the canvas follows it. */
  movePage(from: number, to: number): void {
    const before = this.store.design();
    this.store.edit((design) => movePage(design, from, to));
    const after = this.store.design();
    if (after && after !== before) {
      const held = Math.min(Math.max(to, 0), after.pages.length - 1);
      this.store.select(held);
      this.store.said.set(`Page moved to place ${held + 1}`);
    }
  }

  changePage(change: (page: DesignPage) => DesignPage, key?: string): void {
    const index = this.store.pageIndex();
    const id = this.store.page()?.id ?? '';
    this.store.edit(
      (design) => changePage(design, index, change),
      key === undefined ? undefined : `page.${id}.${key}`,
    );
  }

  // ─── The whole design ─────────────────────────────────────────────────────

  changeTheme(change: (theme: DesignTheme) => DesignTheme, key?: string): void {
    this.store.edit(
      (design) => {
        const theme = change(design.theme);
        return theme === design.theme ? design : { ...design, theme };
      },
      key === undefined ? undefined : `theme.${key}`,
    );
  }

  changeMotion(
    change: (motion: ReportDesign['motion']) => ReportDesign['motion'],
    key?: string,
  ): void {
    this.store.edit(
      (design) => ({ ...design, motion: change(design.motion) }),
      key === undefined ? undefined : `motion.${key}`,
    );
  }

  /** Where a query of a block stands: what it feeds, its repeat, and the sections that can be named. */
  queryPlaceOf(block: DesignBlock): QueryPlace | null {
    if (
      block.kind !== 'TABLE' &&
      block.kind !== 'FIGURE' &&
      block.kind !== 'BIG_NUMBER'
    ) {
      return null;
    }
    return {
      kind: block.kind,
      figureType: block.kind === 'FIGURE' ? block.type : undefined,
      repeat: this.repeatOf(block),
      sections: this.store.sections(),
    };
  }

  /** The repeat a block is under: its own, or else its page's. */
  repeatOf(block: DesignBlock): RepeatOver | null {
    return block.repeat ?? this.store.page()?.repeat?.over ?? null;
  }
}
