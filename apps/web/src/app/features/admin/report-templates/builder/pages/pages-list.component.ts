import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { DesignPage } from '@orbit360/contract';
import { IconComponent } from '../../../../../shared/ui';
import { BuilderActions } from '../builder.actions';
import { BuilderStore } from '../builder.store';
import { countByPage } from '../problems/problem-paths';
import { pageNameOf } from '../canvas/block-names';
import { BUILDER, problemsWords } from '../words';

/**
 * The pages of the design, in order. A press shows a page on the canvas; the
 * page shown carries its own row of actions. A page is moved by dragging its
 * row, by the two arrows of that row, or with Alt and an arrow key.
 */
@Component({
  selector: 'app-pages-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  templateUrl: './pages-list.component.html',
  styleUrl: './pages-list.component.scss',
})
export class PagesListComponent {
  protected readonly store = inject(BuilderStore);
  protected readonly actions = inject(BuilderActions);
  protected readonly words = BUILDER;
  protected readonly nameOf = pageNameOf;

  protected readonly pages = computed(() => this.store.design()?.pages ?? []);
  private readonly counts = computed(() =>
    countByPage(this.store.problems(), this.pages().length),
  );
  /** The row being dragged, and the row it is over. */
  private readonly dragged = signal<number | null>(null);
  protected readonly over = signal<number | null>(null);

  protected problemsAt(index: number): number {
    return this.counts()[index] ?? 0;
  }

  protected problemsLabel(index: number): string {
    return problemsWords(this.problemsAt(index));
  }

  /** What stands beneath a page's name: how much it holds, and when it shows. */
  protected metaOf(page: DesignPage): string {
    const blocks =
      page.blocks.length === 1 ? '1 block' : `${page.blocks.length} blocks`;
    if (page.repeat) return `${blocks}, repeats`;
    return page.showWhen === 'ALWAYS' ? blocks : `${blocks}, conditional`;
  }

  protected key(event: KeyboardEvent, index: number): void {
    if (!event.altKey || this.store.readOnly()) return;
    const by =
      event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (by === 0) return;
    event.preventDefault();
    this.move(index, index + by, event.currentTarget as HTMLElement);
  }

  /** Moves a page and keeps focus on its row, which the list has drawn again elsewhere. */
  protected move(from: number, to: number, row?: HTMLElement): void {
    this.actions.movePage(from, to);
    const list = row?.closest('ol');
    if (!list) return;
    queueMicrotask(() =>
      requestAnimationFrame(() =>
        list.querySelector<HTMLElement>('.prow[aria-current="true"]')?.focus(),
      ),
    );
  }

  // ─── Dragging a row ───────────────────────────────────────────────────────

  protected dragStart(event: DragEvent, index: number): void {
    this.dragged.set(index);
    event.dataTransfer?.setData('text/plain', String(index));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  protected dragOver(event: DragEvent, index: number): void {
    if (this.dragged() === null) return;
    event.preventDefault();
    this.over.set(index);
  }

  protected drop(event: DragEvent, index: number): void {
    event.preventDefault();
    const from = this.dragged();
    this.dragEnd();
    if (from !== null && from !== index) this.actions.movePage(from, index);
  }

  protected dragEnd(): void {
    this.dragged.set(null);
    this.over.set(null);
  }
}
