import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import type { Subscription } from 'rxjs';
import { LOADING, type Loaded, content, failed } from '../data/loaded';
import { type ReaderLists, ReportsToRead } from '../data/reports-to-read';

/**
 * What the readers' list page holds: both lists, loading, there or failed and never two
 * of those at once. Both are read on every visit, which also tells the
 * navigation what there is to read, so an item goes once a release is withdrawn.
 */
@Injectable()
export class ReaderListsStore {
  private readonly reader = inject(ReportsToRead);
  private readonly loaded = signal<Loaded<ReaderLists>>(LOADING);
  private reading: Subscription | null = null;

  readonly lists = this.loaded.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.reading?.unsubscribe());
  }

  load(): void {
    this.reading?.unsubscribe();
    this.loaded.set(LOADING);
    this.reading = this.reader.read().subscribe({
      next: (lists) => this.loaded.set(content(lists)),
      error: (thrown: unknown) => this.loaded.set(failed(thrown)),
    });
  }
}
